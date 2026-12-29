// Chiffrement AES-256-GCM, commun à la page et au robot. Une clé = 32 octets au hasard, en base64url.
const versOctets = (cle) => Uint8Array.from(atob(cle.trim().replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const importer = async (cle) => {
  const o = versOctets(cle);
  if (o.length !== 32) throw new Error("clé de mauvaise longueur");
  return crypto.subtle.importKey("raw", o, "AES-GCM", false, ["encrypt", "decrypt"]);
};

export async function chiffrer(valeur, cle) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importer(cle), new TextEncoder().encode(JSON.stringify(valeur))));
  const r = new Uint8Array(12 + c.length);
  r.set(iv); r.set(c, 12);
  return r;
}

/** Échoue si la clé est fausse ou si le fichier a été modifié. */
export async function dechiffrer(octets, cle) {
  const o = new Uint8Array(octets);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: o.subarray(0, 12) }, await importer(cle), o.subarray(12))));
}
