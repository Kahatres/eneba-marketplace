import { useEffect, useState } from "react";
import {
  ArrowRight,
  ShoppingCart,
  Globe,
  Star,
  ChevronRight,
  BadgeCheck,
  ShieldCheck,
  KeyRound,
  SlidersHorizontal,
} from "lucide-react";
import { Game, Offer, Line, money, useData } from "./api";
import { submitStore } from "./navigation";
import { Save } from "./discovery";
export function NotFound({ product = false }: { product?: boolean }) {
  const title = product ? "Product not found" : "Page not found";
  useEffect(() => {
    document.title = title + " • Eneba";
  }, [title]);
  return (
    <section className="missing">
      <strong>404</strong>
      <h1>{title}</h1>
      <p>
        {product
          ? "This game is unavailable. Explore other offers in the store."
          : "Check the address or browse the games in our store."}
      </p>
      <a className="primary" href="/store">
        Back to store <ArrowRight size={18} />
      </a>
    </section>
  );
}

export function Loading({ error }: { error: string }) {
  return (
    <p role="status">
      {error || "Loading…"}{" "}
      {error && (
        <a data-reload href={location.href}>
          Try again
        </a>
      )}
    </p>
  );
}
function Grid({ games }: { games: Game[] }) {
  return (
    <div className="grid">
      {games.map((g) => (
        <article className="card" key={g.id}>
          <Save game={g} />
          <a href={"/product/" + g.id}>
            <div className="cover">
              <img loading="lazy" src={"/art/" + g.id + ".jpg"} alt="" />
              <span>{g.platform}</span>
            </div>
            <div className="info">
              <strong>
                {g.title} {g.platform} Key
              </strong>
              <small>{g.region}</small>
              <div>
                <s>{money(g.retail)}</s>{" "}
                <em>−{Math.round(100 * (1 - g.price / g.retail))}%</em>
              </div>
              <div className="current-price">
                From <b>{money(g.price)}</b>
              </div>
            </div>
          </a>
        </article>
      ))}
    </div>
  );
}
type HomeData = {
  banners: (Pick<
    Game,
    "id" | "title" | "price" | "retail" | "region" | "platform"
  > & { art: string; label: string })[];
  blocks: { title: string; games: Game[]; link: string }[];
};
export function Home() {
  const { data, error } = useData<HomeData>("home");
  const [index, change] = useState(0);
  if (!data) return <Loading error={error} />;
  const b = data.banners[index];
  return (
    <>
      {b && (
        <div className="featured">
          <a
            href={"/product/" + b.id}
            className="hero"
            style={{
              backgroundImage:
                "linear-gradient(90deg,#130730f5 0%,#1e0a46cf 32%,transparent 70%),url(" +
                b.art +
                ")",
            }}
          >
            <small>{b.label}</small>
            <h1>{b.title}</h1>
            <div className="line">
              <span>{b.platform}</span>
              <Globe size={15} />
              {b.region}
            </div>
            <div className="buy">
              <span className="primary">
                From {money(b.price)} <ArrowRight size={19} />
              </span>
              <s>{money(b.retail)}</s>
              <em>−{Math.round(100 * (1 - b.price / b.retail))}%</em>
            </div>
          </a>
          <div className="slides" aria-label="Featured games">
            {data.banners.map((game, i) => (
              <button
                key={game.id}
                aria-label={"Show " + game.title}
                aria-pressed={i === index}
                onClick={() => change(i)}
              >
                <img alt="" src={"/art/" + game.id + ".jpg"} />
                <div>
                  {game.title}
                  <small>{money(game.price)}</small>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </div>
      )}
      {data.blocks.map((block) => (
        <section key={block.title}>
          <div className="between">
            <h2>{block.title}</h2>
            <a href={block.link}>
              View all <ArrowRight size={17} />
            </a>
          </div>
          <Grid games={block.games} />
        </section>
      ))}
    </>
  );
}
export function Store({ saved }: { saved?: number[] }) {
  const [expanded, toggle] = useState(false);
  const { data, error } = useData<{
    games: Game[];
    platforms: string[];
    regions: string[];
  }>("store" + location.search);
  const params = new URLSearchParams(location.search);
  const q = params.get("q")?.trim();
  const genre = params.get("genre");
  const heading =
    [
      q && `Results for “${q}”`,
      params.get("platform"),
      params.get("region"),
      genre,
      params.get("max") && `Up to €${params.get("max")}`,
    ]
      .filter(Boolean)
      .join(" · ") || "All games";
  if (!data) return <Loading error={error} />;
  if (saved) {
    const games = data.games.filter((g) => saved.includes(g.id));
    return (
      <>
        <h1>Saved games ({games.length})</h1>
        <p>Saved on this browser. Select the heart again to remove a game.</p>
        {games.length ? (
          <Grid games={games} />
        ) : (
          <a className="primary" href="/store">
            Explore games <ArrowRight size={16} />
          </a>
        )}
      </>
    );
  }
  return (
    <>
      <p className="crumb">
        <a href="/">Home</a> <ChevronRight size={14} /> Store
      </p>
      <div className="store">
        <form
          className={expanded ? "filters expanded" : "filters"}
          id="filters"
          onSubmit={(event) => {
            event.preventDefault();
            submitStore(event.currentTarget);
          }}
        >
          <button
            className="toggle"
            type="button"
            aria-expanded={expanded}
            onClick={() => toggle(!expanded)}
          >
            <SlidersHorizontal size={17} /> Filters{" "}
            {["platform", "region", "max"].filter((k) => params.get(k))
              .length || ""}{" "}
            {expanded ? "−" : "+"}
          </button>
          <div className="between">
            <strong>
              <SlidersHorizontal size={17} /> Filters
            </strong>
            <a href="/store">Reset</a>
          </div>
          <input type="hidden" name="q" value={q || ""} />
          {genre && <input type="hidden" name="genre" value={genre} />}
          {(["platform", "region"] as const).map((key) => (
            <fieldset key={key}>
              <legend>{key}</legend>
              {["", ...data[key === "platform" ? "platforms" : "regions"]].map(
                (v) => (
                  <label key={v}>
                    <input
                      type="radio"
                      name={key}
                      value={v}
                      defaultChecked={(params.get(key) || "") === v}
                    />
                    {v || "All"}
                  </label>
                ),
              )}
            </fieldset>
          ))}
          <label>
            Max price (€)
            <input
              type="number"
              step=".01"
              min="0"
              name="max"
              placeholder="Any"
              defaultValue={params.get("max") || ""}
            />
          </label>
          <button>Apply filters</button>
        </form>
        <div className="list">
          <div className="between">
            <h1>
              {heading} <span>({data.games.length})</span>
            </h1>
            <select
              aria-label="Sort by"
              form="filters"
              name="sort"
              defaultValue={params.get("sort") || ""}
              onChange={(e) => e.target.form?.requestSubmit()}
            >
              <option value="">Relevance</option>
              <option value="low">Price ↑</option>
              <option value="high">Price ↓</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>
          {data.games.length ? (
            <Grid games={data.games} />
          ) : (
            <p>
              No games found. <a href="/store">Clear search and filters</a>
            </p>
          )}
        </div>
      </div>
    </>
  );
}
export function Product({
  cart,
  add,
}: {
  cart: Line[];
  add: (line: Line) => void;
}) {
  const {
    data: g,
    error,
    status,
  } = useData<Omit<Game, "price"> & { offers: Offer[] }>(
    location.pathname.slice(1),
  );
  const [added, setAdded] = useState("");
  useEffect(() => {
    if (g) document.title = g.title + " • Eneba";
  }, [g]);
  if (status === 404) return <NotFound product />;
  if (!g) return <Loading error={error} />;
  return (
    <>
      <p className="crumb">
        <a href="/">Home</a> <ChevronRight size={14} />{" "}
        <a href="/store">Store</a> <ChevronRight size={14} />{" "}
        <a href={"/store?genre=" + encodeURIComponent(g.genre)}>{g.genre}</a>
      </p>
      <div className="product">
        <div className="productArt">
          <Save game={g} />
          <img src={"/art/" + g.id + ".jpg"} alt={g.title} />
        </div>
        <div>
          <h1>
            {g.title} {g.platform} Key
          </h1>
          <small>
            <Globe size={16} /> {g.region} ·{" "}
            {g.platform === "Xbox" ? "Xbox" : "PC"} · {g.genre}
          </small>
          <p>{g.description}</p>
          <div className="benefits">
            <span>
              <KeyRound size={18} /> Digital key
            </span>
            <span>
              <ShieldCheck size={18} /> Simulated payment
            </span>
          </div>
          <h2>Compare {g.offers.length} offers</h2>
          {g.offers.map((o, i) => (
            <div key={o.id} className={i === 0 ? "row lowest" : "row"}>
              <div>
                <strong>
                  {o.name} <BadgeCheck size={17} />
                </strong>
                <small>
                  <Star size={14} /> {o.rating}% positive
                </small>
              </div>
              <div className="offerPrice">
                {i === 0 && <small>Lowest price</small>}
                <b>{money(o.cents)}</b>
              </div>
              {cart.some((x) => x.id === o.id) ? (
                <a className="primary" href="/cart">
                  View cart
                </a>
              ) : (
                <button
                  onClick={() => {
                    add({
                      ...o,
                      title: g.title,
                      product: g.id,
                      region: g.region,
                      platform: g.platform,
                    });
                    setAdded(o.name);
                  }}
                >
                  <ShoppingCart size={17} /> Add to cart
                </button>
              )}
            </div>
          ))}
          {added && (
            <p role="status">
              Added offer from {added}. <a href="/cart">Go to cart →</a>
            </p>
          )}
        </div>
      </div>
    </>
  );
}
