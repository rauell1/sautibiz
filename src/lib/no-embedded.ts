// Takes the place of PGlite in the Cloudflare build, which always uses a hosted database.
export const PGlite = {
  create(): never {
    throw new Error("The embedded database does not run on Cloudflare. Add a HYPERDRIVE binding or set DATABASE_URL.");
  },
};
