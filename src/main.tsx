import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useState } from "react";
import { SearchBox, useSaved } from "./discovery";
import {
  Heart,
  ShoppingCart,
  UserRound,
  LayoutGrid,
  Globe2,
  Percent,
} from "lucide-react";
import { Home, Product, Store, Loading, NotFound } from "./catalog";
import { Auth, Cart, Orders } from "./account";
import { api, Line } from "./api";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/montserrat/latin-800.css";
import "./style.css";

import { SessionProvider, useSession } from "./session";
import { navigate, useRoute } from "./navigation";
import { loadCart, writeCart, withCartLock } from "./cart";
const titles: Record<string, string> = {
  "/": "Marketplace",
  "/store": "Store",
  "/saved": "Saved games",
  "/cart": "Shopping cart",
  "/login": "Log in",
  "/register": "Register",
  "/checkout": "Checkout",
  "/orders": "My orders",
};

function App() {
  const route = useRoute();
  const path = location.pathname;
  const { email, error, update } = useSession();
  useLayoutEffect(() => {
    document.title = (titles[path] || "Marketplace") + " • Eneba";
  }, [route]);
  const saved = useSaved();
  const [cart, set] = useState<Line[]>(loadCart);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === "cart" || event.key === null) set(loadCart());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function edit(change: (current: Line[]) => Line[]) {
    return withCartLock(async () => {
      const current = loadCart();
      const next = change(current);
      if (next !== current) writeCart(next);
      set(next);
    });
  }
  function page() {
    if (path === "/") return <Home />;
    if (path === "/store" || path === "/saved")
      return <Store saved={path === "/saved" ? saved : undefined} />;
    if (/^\/product\/[0-9]+$/.test(path))
      return (
        <Product
          cart={cart}
          add={(line) =>
            edit((current) =>
              current.some((item) => item.id === line.id)
                ? current
                : [...current, line],
            )
          }
        />
      );
    if (path === "/cart")
      return (
        <Cart
          cart={cart}
          remove={(id) =>
            edit((current) => current.filter((item) => item.id !== id))
          }
        />
      );
    if (!["/login", "/register", "/orders", "/checkout"].includes(path))
      return <NotFound />;
    if (email === undefined) return <Loading error={error} />;
    if (!email)
      return (
        <Auth next={["/checkout", "/orders"].includes(path) ? path : "/"} />
      );
    if (path === "/checkout") return <Cart cart={cart} email={email} />;
    if (path === "/orders") return <Orders />;
    return <a href="/">Go home</a>;
  }
  return (
    <>
      <header>
        <div className="wrap top">
          <a className="brand" href="/">
            <i />
            eneba
          </a>
          <SearchBox key={route} />
          <span className="locale">
            <Globe2 size={17} /> English EU | EUR
          </span>
          <a className="basket" href="/saved" aria-label="Saved games">
            <Heart />
            {saved.length > 0 && <sup>{saved.length}</sup>}
          </a>
          <a href="/cart" className="basket" aria-label={"Cart " + cart.length}>
            <ShoppingCart />
            {cart.length > 0 && <sup>{cart.length}</sup>}
          </a>
          {email ? (
            <>
              <a href="/orders" title={email}>
                Orders
              </a>
              <button
                className="text"
                onClick={async () => {
                  await api("logout", {});
                  await edit(() => []);
                  update(null);
                  navigate("/", true);
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <a href="/login">
                <UserRound size={18} /> Log in
              </a>
              <a href="/register">Register</a>
            </>
          )}
        </div>
        <nav>
          <div className="wrap">
            <a href="/store">
              <LayoutGrid size={18} /> Store
            </a>
            <a href="/store?platform=Steam">Steam</a>
            <a href="/store?platform=Xbox">Xbox</a>
            <a href="/store?region=GLOBAL">Global keys</a>
            <a href="/store?max=9.99" className="deal">
              <Percent size={16} /> Under €10
            </a>
            <a href="/orders">My orders</a>
            <span>Internship demo</span>
          </div>
        </nav>
      </header>
      <main key={route} className="wrap">
        {page()}
      </main>
      <footer className="wrap">
        Unofficial internship project · Simulated orders only · No real keys or
        payments
      </footer>
    </>
  );
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
createRoot(document.getElementById("root")!).render(
  <SessionProvider>
    <App />
  </SessionProvider>,
);
