// Compression puis chiffrement AES-256-GCM, communs à la page et au robot. Une clé = 32 octets au hasard, en base64url.
const versOctets = (cle) => Uint8Array.from(atob(cle.trim().replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const importer = async (cle) => {
  const o = versOctets(cle);
  if (o.length !== 32) throw new Error("clé de mauvaise longueur");
  return crypto.subtle.importKey("raw", o, "AES-GCM", false, ["encrypt", "decrypt"]);
};

const passer = async (o, flux) => new Uint8Array(await new Response(new Blob([o]).stream().pipeThrough(flux)).arrayBuffer());

export async function chiffrer(valeur, cle) {
  const clair = await passer(new TextEncoder().encode(JSON.stringify(valeur)), new CompressionStream("gzip"));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importer(cle), clair));
  const r = new Uint8Array(12 + c.length);
  r.set(iv); r.set(c, 12);
  return r;
}

/** Échoue si la clé est fausse ou si le fichier a été modifié. */
export async function dechiffrer(octets, cle) {
  const o = new Uint8Array(octets);
  let clair = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: o.subarray(0, 12) }, await importer(cle), o.subarray(12)));
  if (clair[0] === 0x1f && clair[1] === 0x8b) clair = await passer(clair, new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(clair));
}

/** Nom de fichier d'une fiche : ne révèle ni la séance ni sa date. */
export async function nomFiche(id, cle) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`fiche:${cle}:${id}`)));
  return [...h.subarray(0, 10)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
