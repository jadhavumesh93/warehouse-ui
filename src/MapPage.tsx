import { useEffect, useState } from "react";
import { api } from "./api";
import { useAuth } from "./auth";

interface PalletSummary {
  id: number;
  pallet_number: string;
  item_name: string;
  quantity: number;
}

interface PalletDetail extends PalletSummary {
  barcode: string;
  location: string | null;
  created_at: string;
  created_by: { id: number; username: string };
}

interface Cell {
  label: string;
  is_transfer_point: boolean;
  occupied: boolean;
  pallet: PalletSummary | null;
}

export default function MapPage() {
  const { user } = useAuth();
  const [cells, setCells] = useState<Cell[]>([]);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [selectedPallet, setSelectedPallet] = useState<PalletDetail | null>(null);
  const [showLoad, setShowLoad] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function fetchCells() {
    const r = await api<Cell[]>("/api/locations/");
    if (r.ok) setCells(r.data);
  }

  // Poll every 3 seconds so changes made in another session appear within the
  // brief's 5-second requirement. Also refetch after each user action below.
  useEffect(() => {
    fetchCells();
    const id = setInterval(fetchCells, 3000);
    return () => clearInterval(id);
  }, []);

  async function onCellClick(cell: Cell) {
    setSelected(cell);
    if (cell.occupied && cell.pallet) {
      const r = await api<PalletDetail>(`/api/pallets/${cell.pallet.id}/`);
      if (r.ok) setSelectedPallet(r.data);
    } else {
      setSelectedPallet(null);
    }
  }

  async function unload() {
    if (!selected?.pallet) return;
    if (!confirm(`Unload ${selected.pallet.pallet_number} from ${selected.label}?`)) return;
    const r = await api(`/api/pallets/${selected.pallet.id}/unload/`, { method: "POST" });
    if (r.ok) {
      setToast(`Unloaded ${selected.pallet.pallet_number} from ${selected.label}.`);
    } else {
      setToast(r.data.detail || "Unload failed.");
    }
    setSelected(null);
    setSelectedPallet(null);
    await fetchCells();
  }

  const canOperate = user?.role === "admin" || user?.role === "technician";

  return (
    <div className="map-page">
      <header className="page-header">
        <h1>Warehouse map</h1>
        {canOperate && (
          <button className="primary" onClick={() => setShowLoad(true)}>
            Load pallet
          </button>
        )}
      </header>

      <div className="legend">
        <span>
          <span className="swatch free" /> Free storage
        </span>
        <span>
          <span className="swatch occupied" /> Occupied storage
        </span>
        <span>
          <span className="swatch transfer" /> Transfer point (A1)
        </span>
      </div>

      <div className="grid" role="grid" aria-label="Warehouse floor">
        {cells.map((cell) => {
          const state = cell.is_transfer_point
            ? "transfer"
            : cell.occupied
            ? "occupied"
            : "free";
          return (
            <button
              key={cell.label}
              className={`cell ${state}${selected?.label === cell.label ? " selected" : ""}`}
              onClick={() => onCellClick(cell)}
              aria-label={`${cell.label}: ${state}`}
            >
              <span className="cell-label">{cell.label}</span>
              <span className="cell-mark" aria-hidden="true">
                {cell.is_transfer_point ? "↔" : cell.occupied ? "●" : "○"}
              </span>
            </button>
          );
        })}
      </div>

      {selected && (
        <aside className="panel">
          <h2>{selected.label}</h2>
          {selected.is_transfer_point && (
            <p>
              Transfer point — pallets pass through here but it is not counted
              as storage.
            </p>
          )}
          {!selected.is_transfer_point && !selected.occupied && (
            <p>Free storage cell.</p>
          )}
          {selectedPallet && (
            <>
              <table className="details">
                <tbody>
                  <tr>
                    <th>Pallet number</th>
                    <td>{selectedPallet.pallet_number}</td>
                  </tr>
                  <tr>
                    <th>Barcode</th>
                    <td>{selectedPallet.barcode}</td>
                  </tr>
                  <tr>
                    <th>Item</th>
                    <td>{selectedPallet.item_name}</td>
                  </tr>
                  <tr>
                    <th>Quantity</th>
                    <td>{selectedPallet.quantity}</td>
                  </tr>
                  <tr>
                    <th>Loaded at</th>
                    <td>{new Date(selectedPallet.created_at).toLocaleString()}</td>
                  </tr>
                  <tr>
                    <th>By</th>
                    <td>{selectedPallet.created_by.username}</td>
                  </tr>
                </tbody>
              </table>
              {canOperate && (
                <button className="danger" onClick={unload}>
                  Unload
                </button>
              )}
            </>
          )}
          <button onClick={() => { setSelected(null); setSelectedPallet(null); }}>
            Close
          </button>
        </aside>
      )}

      {showLoad && (
        <LoadDialog
          onClose={() => setShowLoad(false)}
          onLoaded={async (msg) => {
            setToast(msg);
            setShowLoad(false);
            await fetchCells();
          }}
        />
      )}

      {toast && (
        <div className="toast" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </div>
  );
}

function LoadDialog({
  onClose,
  onLoaded,
}: {
  onClose: () => void;
  onLoaded: (msg: string) => void;
}) {
  const [palletNumber, setPalletNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<{ available: boolean; location: string | null } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Debounced availability check while typing the pallet number.
  useEffect(() => {
    if (!palletNumber) {
      setCheck(null);
      return;
    }
    const id = setTimeout(async () => {
      const r = await api(`/api/pallets/check-number/?value=${encodeURIComponent(palletNumber)}`);
      if (r.ok) setCheck({ available: r.data.available, location: r.data.location });
    }, 400);
    return () => clearTimeout(id);
  }, [palletNumber]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const r = await api("/api/pallets/load/", {
      method: "POST",
      body: JSON.stringify({
        pallet_number: palletNumber,
        barcode,
        item_name: itemName,
        quantity: Number(quantity),
        destination: destination.toUpperCase(),
      }),
    });
    setSubmitting(false);
    if (r.ok) onLoaded(`Loaded ${palletNumber} into ${destination.toUpperCase()}.`);
    else setError(r.data.detail || "Load failed.");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>Load pallet</h2>
        <label>
          Pallet number
          <input
            value={palletNumber}
            onChange={(e) => setPalletNumber(e.target.value)}
            required
          />
          {check && !check.available && (
            <small className="error">Already in stock at {check.location}</small>
          )}
          {check && check.available && <small className="ok">Available</small>}
        </label>
        <label>
          Barcode
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} required />
        </label>
        <label>
          Item / product name
          <input value={itemName} onChange={(e) => setItemName(e.target.value)} required />
        </label>
        <label>
          Quantity
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </label>
        <label>
          Destination
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            maxLength={2}
            placeholder="e.g. B2"
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={submitting}>
            {submitting ? "Loading…" : "Load"}
          </button>
        </div>
      </form>
    </div>
  );
}