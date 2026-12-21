import { loadCart, writeCart, withCartLock } from "./cart";
import { navigate } from "./navigation";
import { useSession } from "./session";
import { PriceChange } from "./api";
import { useState } from "react";
import { Trash2, Copy } from "lucide-react";
import { api, Line, money, Receipt, useData } from "./api";
import { Loading } from "./catalog";
export function Auth({ next }: { next: string }) {
  const { update } = useSession();
  const [register, toggle] = useState(location.pathname === "/register");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        try {
          const email = await api<string>(
            register ? "register" : "login",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
          update(email);
          navigate(next, true);
        } catch (e) {
          fail((e as Error).message);
          wait(false);
        }
      }}
    >
      <h1>{register ? "Create account" : "Log in"}</h1>
      <p>Demo only. Use a test email and a unique password.</p>
      <label>
        Email
        <input type="email" name="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          minLength={8}
          maxLength={72}
          required
          placeholder="At least 8 characters"
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{register ? "Register" : "Log in"}</button>
      <button
        type="button"
        className="text"
        onClick={() => {
          toggle(!register);
          fail("");
        }}
      >
        {register ? "Already registered? Log in" : "New here? Register"}
      </button>
    </form>
  );
}
export function Cart({
  cart,
  remove,
  email,
}: {
  cart: Line[];
  remove?: (id: number) => void;
  email?: string;
}) {
  const checkout = !!email;
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const total = cart.reduce((sum, o) => sum + o.cents, 0);
  async function pay() {
    wait(true);
    try {
      await withCartLock(async () => {
        const snapshot = JSON.stringify(cart);
        if (localStorage.getItem("cart") !== snapshot)
          throw Error(
            "Your cart changed in another tab. Reload before paying.",
          );
        const token = localStorage.getItem("token") || crypto.randomUUID();
        localStorage.setItem("token", token);
        try {
          const order = await api<{ id: string }>("checkout", {
            expectedEmail: email,
            token,
            total,
            ids: cart.map((x) => x.id),
          });
          writeCart(
            loadCart().filter(
              (line) => !cart.some((item) => item.id === line.id),
            ),
          );
          window.dispatchEvent(new StorageEvent("storage", { key: "cart" }));
          navigate("/orders?paid=" + order.id, true);
        } catch (e) {
          if (
            e instanceof PriceChange &&
            localStorage.getItem("cart") === JSON.stringify(cart)
          ) {
            writeCart(
              cart.map((line) => ({ ...line, cents: e.prices[line.id] })),
            );
            window.dispatchEvent(new StorageEvent("storage", { key: "cart" }));
          }
          throw e;
        }
      });
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  if (!cart.length)
    return (
      <>
        <h1>Your cart is empty</h1>
        <a href="/store">Explore the store →</a>
      </>
    );
  return (
    <section className="narrow">
      <h1>{checkout ? "Checkout" : "Shopping cart"}</h1>
      {checkout && (
        <p>
          Purchasing as <strong>{email}</strong>
        </p>
      )}
      {cart.map((o) => (
        <div className="row" key={o.id}>
          <a className="cartItem" href={"/product/" + o.product}>
            <img alt="" src={"/art/" + o.product + ".jpg"} />
            <div>
              {o.title}
              <small>
                {o.platform} · {o.region} · {o.name}
              </small>
            </div>
          </a>
          <b>{money(o.cents)}</b>
          {!checkout && (
            <button
              className="text"
              aria-label={"Remove " + o.title}
              onClick={() => remove?.(o.id)}
            >
              <Trash2 size={20} />
            </button>
          )}
        </div>
      ))}
      <h2>Total {money(total)}</h2>
      {checkout ? (
        <>
          <p>
            Simulated payment. No money will be charged. Demo keys cannot be
            redeemed.
          </p>
          <button disabled={busy} onClick={pay}>
            Pay {money(total)} · Demo
          </button>{" "}
          <a href="/cart">Edit cart</a>
        </>
      ) : (
        <a className="primary" href="/checkout">
          Checkout
        </a>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function Orders() {
  const { data, error } = useData<Receipt[]>("orders");
  const [copied, set] = useState("");
  if (!data) return <Loading error={error} />;
  const paid = new URLSearchParams(location.search).get("paid");
  return (
    <div className="narrow">
      <h1>Order history</h1>
      {data.some((r) => r.id === paid) && (
        <h2>Payment successful · Your demo keys are ready</h2>
      )}
      {!data.length && <a href="/store">No purchases yet. Browse games →</a>}
      {data.map((r, i) => (
        <div key={r.code}>
          {data[i - 1]?.id !== r.id && (
            <p>
              #{r.id.slice(0, 8)} · {new Date(r.created).toLocaleString()}
            </p>
          )}
          <div className="row">
            <div>
              {r.title} · {money(r.cents)}
              <small>
                {r.platform} · {r.region} · {r.name}
              </small>
              <code>{r.code}</code>
            </div>
            <button
              className="text"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(r.code);
                  set(r.code);
                } catch {
                  set("manual");
                }
              }}
            >
              <Copy size={17} />
              {copied === r.code ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      ))}
      {copied === "manual" && <p>Select the key and copy it manually.</p>}
    </div>
  );
}
