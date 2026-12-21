import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import { notifySessionChange } from "./cart";

type Session = {
  email: string | null | undefined;
  error: string;
  update: (email: string | null) => void;
};

const SessionContext = createContext<Session | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw Error("SessionProvider is missing");
  return value;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<Session["email"]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<string | null>("me").then(
      (value) => {
        if (active) setEmail(value);
      },
      (reason) => {
        if (active) setError(reason.message);
      },
    );
    // Revalidate after an auth change in another tab, discarding private views.
    function sync(event: StorageEvent) {
      if (event.key === "session-change") location.reload();
    }
    function expire() {
      setEmail(null);
    }
    window.addEventListener("storage", sync);
    window.addEventListener("session-expired", expire);
    return () => {
      active = false;
      window.removeEventListener("storage", sync);
      window.removeEventListener("session-expired", expire);
    };
  }, []);
  function update(value: string | null) {
    setEmail(value);
    notifySessionChange();
  }
  return (
    <SessionContext.Provider value={{ email, error, update }}>
      {children}
    </SessionContext.Provider>
  );
}
