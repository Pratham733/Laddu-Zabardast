// Emit SQL from the current Go API's public catalog representation, including legacy defaults.
const origin = new URL(process.argv[2] || "http://127.0.0.1:8080");
async function read(path) {
  const response = await fetch(new URL(path, origin));
  if (!response.ok) throw new Error(path + " returned " + response.status);
  return response.json();
}
function literal(value) {
  if (typeof value !== "string" || value.includes("\0"))
    throw new Error("Invalid snapshot field");
  return "'" + value.replaceAll("'", "''") + "'";
}
const [{ products }, banners, settings] = await Promise.all([
  read("/products"),
  read("/banner"),
  read("/storefront/settings"),
]);
const sql = [];
for (const product of products) {
  if (!product.id || !product.name || !product.category)
    throw new Error("Incomplete product");
  sql.push(
    "INSERT INTO products(packet) VALUES (" +
      literal(JSON.stringify(product)) +
      ") ON CONFLICT(id) DO UPDATE SET packet=excluded.packet;"
  );
}
for (const banner of banners) {
  sql.push(
    "INSERT INTO banners(id,packet) VALUES (" +
      literal(banner.id) +
      "," +
      literal(JSON.stringify(banner)) +
      ") ON CONFLICT(id) DO UPDATE SET packet=excluded.packet;"
  );
}
if (!Array.isArray(settings.hiddenShortcuts))
  throw new Error("Invalid settings");
sql.push(
  "INSERT INTO storefront_settings(id,shortcuts) VALUES ('home'," +
    literal(JSON.stringify(settings.hiddenShortcuts)) +
    ") ON CONFLICT(id) DO UPDATE SET shortcuts=excluded.shortcuts;"
);
process.stdout.write(sql.join("\n") + "\n");
