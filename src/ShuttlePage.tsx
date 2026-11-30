import { useEffect, useState } from "react";
import { api } from "./api";

interface Shuttle {
  identifier: string;
  status: string;
  battery_percentage: number;
}

export default function ShuttlePage() {
  const [shuttle, setShuttle] = useState<Shuttle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const r = await api<Shuttle>("/api/shuttle/");
      if (r.ok) setShuttle(r.data);
      else setError(r.data.detail || "Could not load shuttle.");
    })();
  }, []);

  return (
    <div className="page">
      <h1>Shuttle</h1>
      {error && <p className="error">{error}</p>}
      {shuttle && (
        <table className="details">
          <tbody>
            <tr>
              <th>Identifier</th>
              <td>{shuttle.identifier}</td>
            </tr>
            <tr>
              <th>Status</th>
              <td>{shuttle.status}</td>
            </tr>
            <tr>
              <th>Battery</th>
              <td>{shuttle.battery_percentage}%</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}