import { accessSync } from "node:fs";
import { service } from "./index.js";

// A local competition demo using the same anonymous API as the hosted game.
if (process.env.NODE_ENV === "production")
  throw Error("Use npm start for deployment");
try {
  accessSync(new URL("../../client/dist/index.html", import.meta.url));
} catch {
  throw Error("Build the client with npm run build before starting the demo.");
}
const server = service({ showcase: true });
server.http.listen(5267, "127.0.0.1", () =>
  console.log("Play WARGRID at http://127.0.0.1:5267/wargrid.html"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close().then(() => process.exit(0)));
