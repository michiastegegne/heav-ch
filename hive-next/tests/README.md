# Studio regression checks

Run from `hive-next` after `npm ci` with Node 22.13 or later.

The finance tests use fixed dates and run offline.

```sh
node --experimental-strip-types --test tests/finance.test.mjs
```

For the API tests, use a clean checkout without local production environment files. Start the fixture server in one terminal.

```sh
node ../tests/hive-next/backend.mjs
```

In a second terminal, build and start the app against that server. Keep the same variables for both commands.

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4499
export NEXT_PUBLIC_SUPABASE_ANON_KEY=test-public-key
export HIVE_ENABLE_EMAIL_SEND=false
npm run build && node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 4190
```

Run the suite in a third terminal.

```sh
node --experimental-strip-types --test tests/*.test.mjs
```

The fixture login and request targets are local. Stop both servers after testing. The test build embeds the local API URL and is for local use only.
