import { AccountSidebar } from "./customer-shell";

type Variant = "overview" | "cars" | "documents";

const block = (h: number, extra = {}) => ({ height: h, ...extra });

// Loading screen for the account area: the real sidebar, then placeholders
// shaped like what is about to appear, so nothing jumps when data arrives.
export function AccountSkeleton({
  active,
  variant,
  label,
}: {
  active: "bookings" | "favourites" | "documents";
  variant: Variant;
  label: string;
}) {
  return (
    <div className="customer-workspace acct" aria-busy="true">
      <AccountSidebar active={active} />
      <main className="acct-main">
        <p className="acct-sr" role="status">
          {label}
        </p>
        <div className="acct-topbar" aria-hidden="true">
          <span className="acct-sk acct-sk-line" style={{ width: 84 }} />
          <span
            className="acct-sk"
            style={{ width: 188, height: 38, borderRadius: 999 }}
          />
        </div>
        <div className="acct-page" aria-hidden="true">
          {variant === "overview" ? (
            <>
              <div
                className="acct-sk"
                style={block(320, { borderRadius: 28 })}
              />
              <div
                className="acct-sk"
                style={block(56, { borderRadius: 16, margin: "18px 0 44px" })}
              />
              <div
                className="acct-sk acct-sk-line"
                style={{ width: 200, height: 26, marginBottom: 16 }}
              />
              <div
                className="acct-sk"
                style={{ width: 380, maxWidth: "100%", height: 44, borderRadius: 999, marginBottom: 20 }}
              />
              {[0, 1].map((n) => (
                <div key={n} className="acct-sk-row">
                  <span className="acct-sk" style={block(150, { borderRadius: 14 })} />
                  <div>
                    <span className="acct-sk acct-sk-line" style={{ width: "30%" }} />
                    <span className="acct-sk acct-sk-line" style={{ width: "55%", height: 22 }} />
                    <span className="acct-sk acct-sk-line" style={{ width: "75%" }} />
                    <span className="acct-sk acct-sk-line" style={{ width: "40%" }} />
                  </div>
                  <div>
                    <span className="acct-sk acct-sk-line" style={{ width: "60%", height: 26 }} />
                    <span className="acct-sk acct-sk-line" style={{ width: "90%" }} />
                  </div>
                </div>
              ))}
            </>
          ) : (
            <>
              <div className="acct-head">
                <span
                  className="acct-sk acct-sk-line"
                  style={{ width: "min(360px, 70%)", height: 32, marginBottom: 12 }}
                />
                <span className="acct-sk acct-sk-line" style={{ width: "min(520px, 90%)" }} />
              </div>
              <div
                className={
                  variant === "cars" ? "acct-sk-grid acct-sk-cars" : "acct-sk-grid"
                }
              >
                {Array.from({ length: variant === "cars" ? 3 : 4 }, (_, n) => (
                  <div key={n} className="acct-sk-card">
                    {variant === "cars" && (
                      <span className="acct-sk" style={block(170, { borderRadius: 14 })} />
                    )}
                    <span className="acct-sk acct-sk-line" style={{ width: "60%", height: 20 }} />
                    <span className="acct-sk acct-sk-line" style={{ width: "40%" }} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
