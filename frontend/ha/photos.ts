// The house book's photos. Home Assistant gives them only to who is logged in, and one of a private
// entry only to admins; a picture on the page can't log in, so its address is signed: for this
// user, and for an hour.
import { nothing } from "lit";
import { until } from "lit/directives/until.js";
import type { Hass } from "./hass";

const PHOTOS_URL = "/api/homeslice/photos";
/** How long an address is good for (seconds); it is signed again once half of that is over. */
const EXPIRES = 3600;

type Signer = Pick<Hass, "callWS">;
interface Signed {
  at: number;
  /** Undefined until it is signed (or if that failed: never asked for without a signature, Home Assistant takes that for a failed login). */
  url?: string;
  signing: Promise<string | undefined>;
}
let signer: Signer | undefined;
const known = new Map<string, Signed>();

/** Who signs: the page's Home Assistant (a card's, the editor's). */
export const signPhotosWith = (hass: Signer | undefined) => {
  signer = hass ?? signer;
};

function signed(file: string): Signed | undefined {
  const have = known.get(file);
  if (!signer || (have && Date.now() - have.at < (EXPIRES * 1000) / 2)) return have;
  const next: Signed = {
    at: Date.now(),
    // (the address before is good for a while yet)
    url: have?.url,
    signing: signer.callWS<{ path: string }>({ type: "auth/sign_path", path: `${PHOTOS_URL}/${encodeURIComponent(file)}`, expires: EXPIRES }).then(
      (r) => (next.url = r.path),
      () => (next.url = undefined),
    ),
  };
  known.set(file, next);
  return next;
}

/** A photo's address, from its file name, once it is signed. */
export const photoUrl = async (file: string) => signed(file)?.signing;

/** The same for a template's `src` or `href`: there as soon as it is signed. */
export function photoSrc(file: string) {
  const s = signed(file);
  return s ? (s.url ?? until(s.signing.then((url) => url ?? nothing), nothing)) : nothing;
}

/** Once every photo asked for so far has its address (or none): drawn again, a template has them all. */
export const photosSigned = () => Promise.all([...known.values()].map((s) => s.signing));
