import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { api } from "./api";

interface Summary {
  occupied_count: number;
  free_count: number;
  total_storage_cells: number;
}

interface Point {
  date: string;
  occupied_count: number;
  free_count: number;
  is_live: boolean;
}

interface CurrentPallet {
  id: number;
  pallet_number: string;
  item_name: string;
  quantity: number;
  location: string;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [history, setHistory] = useState<Point[]>([]);
  const [pallets, setPallets] = useState<CurrentPallet[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [s, h, locs] = await Promise.all([
        api<Summary>("/api/dashboard/summary/"),
        api<{ points: Point[] }>("/api/dashboard/history/"),
        api<any[]>("/api/locations/"),
      ]);
      if (s.ok) setSummary(s.data);
      else setError(s.data.detail || "Could not load summary.");

      if (h.ok) setHistory(h.data.points);

      if (locs.ok) {
        const current: CurrentPallet[] = locs.data
          .filter((c: any) => c.occupied && c.pallet)
          .map((c: any) => ({ ...c.pallet, location: c.label }));
        setPallets(current);
      }
    })();
  }, []);

  return (
    <div className="page">
      <h1>Dashboard</h1>
      {error && <p className="error">{error}</p>}

      {summary && (
        <div className="stat-row">
          <div className="stat">
            <span className="stat-value">{summary.occupied_count}</span>
            <span className="stat-label">Occupied</span>
          </div>
          <div className="stat">
            <span className="stat-value">{summary.free_count}</span>
            <span className="stat-label">Free</span>
          </div>
          <div className="stat">
            <span className="stat-value">{summary.total_storage_cells}</span>
            <span className="stat-label">Total cells</span>
          </div>
        </div>
      )}

      <h2>Occupancy — last 7 days</h2>
      <p className="muted">
        Each point is an end-of-day snapshot over the 24 storage cells. The last
        point (today) is computed live from current stock, so it always matches
        the map.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={history} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis domain={[0, 24]} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="occupied_count"
              name="Occupied"
              stroke="#c0392b"
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="free_count"
              name="Free"
              stroke="#27ae60"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <h2>Current pallets</h2>
      {pallets.length === 0 ? (
        <p className="muted">No pallets in stock.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Pallet</th>
              <th>Item</th>
              <th>Qty</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {pallets.map((p) => (
              <tr key={p.id}>
                <td>{p.pallet_number}</td>
                <td>{p.item_name}</td>
                <td>{p.quantity}</td>
                <td>{p.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}