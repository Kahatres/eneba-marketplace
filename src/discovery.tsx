import { useEffect, useState } from "react";
import { ArrowRight, Heart, Search } from "lucide-react";
import { navigate, submitStore } from "./navigation";
import { Game, money } from "./api";

export function SearchBox() {
  const [query, setQuery] = useState(
    new URLSearchParams(location.search).get("q") || "",
  );
  const [open, show] = useState(false);
  const [games, setGames] = useState<Game[] | null>(null);
  const [active, select] = useState(-1);
  useEffect(() => {
    setGames(null);
    select(-1);
    if (!open || query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/store?q=" + encodeURIComponent(query),
          { signal: controller.signal },
        );
        if (response.ok) {
          const data = await response.json();
          if (!controller.signal.aborted) setGames(data.games.slice(0, 5));
        }
      } catch {
        /* Enter still submits a full store search. */
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);
  return (
    <form
      action="/store"
      className="search"
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        show(false);
        if (open && games?.[active]) navigate("/product/" + games[active].id);
        else submitStore(e.currentTarget);
      }}
    >
      <button className="text" aria-label="Search">
        <Search />
      </button>
      <input
        name="q"
        type="search"
        value={query}
        autoComplete="off"
        placeholder="Search for games"
        aria-label="Search for games"
        maxLength={80}
        onFocus={() => show(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          show(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            show(false);
          }
          if (
            open &&
            games?.length &&
            ["ArrowDown", "ArrowUp"].includes(e.key)
          ) {
            e.preventDefault();
            select((i) =>
              e.key === "ArrowDown"
                ? (i + 1) % games.length
                : i <= 0
                  ? games.length - 1
                  : i - 1,
            );
          }
        }}
      />
      {open && games && (
        <div className="results">
          {games.map((g, i) => (
            <a
              key={g.id}
              href={"/product/" + g.id}
              className={i === active ? "highlight" : ""}
              onFocus={() => select(i)}
            >
              <img src={"/art/" + g.id + ".jpg"} alt="" />
              <div>
                {g.title}
                <small>
                  {g.platform} · {g.region}
                </small>
              </div>
              <strong>{money(g.price)}</strong>
            </a>
          ))}
          {!games.length && (
            <p role="status">No matches. Try a shorter title.</p>
          )}
          <a href={"/store?q=" + encodeURIComponent(query)}>
            Search the full store <ArrowRight size={17} />
          </a>
        </div>
      )}
    </form>
  );
}

function readSaved(): number[] {
  try {
    const items = JSON.parse(localStorage.getItem("saved") || "[]");
    return Array.isArray(items) ? items.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}
export function useSaved() {
  const [ids, set] = useState(readSaved);
  useEffect(() => {
    const reload = () => set(readSaved());
    window.addEventListener("saved", reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener("saved", reload);
      window.removeEventListener("storage", reload);
    };
  }, []);
  return ids;
}
export function Save({ game }: { game: Pick<Game, "id" | "title"> }) {
  const ids = useSaved();
  const saved = ids.includes(game.id);
  return (
    <button
      className="heart"
      aria-label={(saved ? "Unsave " : "Save ") + game.title}
      aria-pressed={saved}
      onClick={() => {
        const current = readSaved();
        localStorage.setItem(
          "saved",
          JSON.stringify(
            current.includes(game.id)
              ? current.filter((id) => id !== game.id)
              : [...current, game.id],
          ),
        );
        window.dispatchEvent(new Event("saved"));
      }}
    >
      <Heart size={20} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
