import { useCallback, useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { adminApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";

// Runtime platform levers. The server owns the definitions (key, label, bounds,
// default) and returns them alongside the current values, so this form renders
// itself — adding a new setting backend-side needs no change here.
//
// Every save is audit-logged server-side; these are commercial values (what a
// call costs, what the platform keeps), so the trail matters.
function AdminSettings() {
  const dispatch = useDispatch();
  const token = useSelector((state) => state.auth.token);

  const [settings, setSettings] = useState([]);
  const [draft, setDraft] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await adminApi.getSettings(token);
      const list = data.data?.settings || [];
      setSettings(list);
      setDraft(Object.fromEntries(list.map((s) => [s.key, String(s.value)])));
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load settings.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Only send what actually changed, so the audit entry names the real edit
  // rather than listing every key on every save.
  const changed = settings.filter((s) => String(s.value) !== String(draft[s.key] ?? ""));

  const handleSave = async () => {
    if (changed.length === 0) return;
    setSaving(true);
    setError("");
    try {
      const patch = Object.fromEntries(changed.map((s) => [s.key, Number(draft[s.key])]));
      const { data } = await adminApi.updateSettings(token, patch);
      const list = data.data?.settings || [];
      setSettings(list);
      setDraft(Object.fromEntries(list.map((s) => [s.key, String(s.value)])));
      dispatch(toastShown({ type: "success", message: "Settings saved" }));
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save settings.");
    } finally {
      setSaving(false);
    }
  };

  const explain = (key) => {
    switch (key) {
      case "streamPreviewSeconds":
        return "How long a non-subscriber can watch any live stream before the paywall. Their Agora token is issued with exactly this lifetime, so the cut-off is enforced by the server, not the browser. Set to 0 to require a subscription immediately.";
      case "callFreeSeconds":
        return "Free talk time on a viewer's first connected call with each creator. Once used with a creator it never returns for that pairing, so it can't be farmed by hanging up and redialling. Set to 0 to bill from the first second.";
      case "platformFeePercent":
        return "Share of every call charge the platform keeps. The viewer is always debited the full rate; the creator receives the remainder. Set to 0 to pass everything to creators.";
      default:
        return null;
    }
  };

  if (loading) return <p className="muted">Loading settings…</p>;

  return (
    <section className="admin-page">
      <header style={{ marginBottom: "1.25rem" }}>
        <h2 className="text-2xl font-bold">Platform settings</h2>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          These take effect immediately, without a redeploy. Changes are recorded in the audit log.
        </p>
      </header>

      {error && <p className="error-text">{error}</p>}

      <div className="stack" style={{ gap: "1rem", maxWidth: 640 }}>
        {settings.map((s) => (
          <div key={s.key} className="card" style={{ padding: "1rem" }}>
            <label style={{ display: "block" }}>
              <span style={{ fontWeight: 600 }}>{s.label}</span>
              <input
                type="number"
                min={s.min}
                max={s.max}
                value={draft[s.key] ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, [s.key]: e.target.value }))}
                style={{ marginTop: 6, maxWidth: 180 }}
              />
            </label>
            <p className="muted" style={{ fontSize: "0.85rem", margin: "8px 0 0" }}>
              {explain(s.key)}
            </p>
            <p className="muted" style={{ fontSize: "0.8rem", margin: "6px 0 0" }}>
              Allowed {s.min}–{s.max} · default {s.default}
            </p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3" style={{ marginTop: "1.25rem" }}>
        <button
          type="button"
          className="btn primary"
          onClick={handleSave}
          disabled={saving || changed.length === 0}
        >
          {saving ? "Saving…" : changed.length === 0 ? "No changes" : `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`}
        </button>
        {changed.length > 0 && (
          <button
            type="button"
            className="btn ghost-btn"
            onClick={() => setDraft(Object.fromEntries(settings.map((s) => [s.key, String(s.value)])))}
            disabled={saving}
          >
            Discard
          </button>
        )}
      </div>
    </section>
  );
}

export default AdminSettings;
