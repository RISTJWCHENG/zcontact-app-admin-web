# zcontact Dashboard

[Open the English ICP preview](https://hwssg-siaaa-aaaab-ahgiq-cai.icp0.io/).

The preview includes an overview, app presets, user/group/community/channel directories, canister health, shards, archives, quotas, community bans, access roles, and the audit log. The data and mutations are simulated in the browser. Refresh or use **Reset demo** to clear session changes.

## Frontend

Serve `public/` over HTTP. The existing mainnet canister serves the preview as certified assets. To publish an updated preview to that asset module, run `dfx deploy zcontact-app-admin-web --network ic --no-asset-upgrade` using an authorized identity.

## Backend

The Motoko actor in `backend/` persists app presets, administrator roles, and a rolling log of the latest 500 changes. The owner is configured at installation. Editors can update presets, auditors can read presets and audit entries, and only the owner can manage access. Updates use a revision check and require a reason. Check that the backend builds from the `backend/` directory with `dfx build --check dashboard`.

The backend is not installed on mainnet and the preview does not call it. The intended production build serves certified frontend assets and the authenticated API from the same canister. Live data requires validated interfaces and an explicit authorization model for the chat canisters. Community bans are scoped to a community. Archive and quota operations need confirmed business endpoints before enabling writes.
