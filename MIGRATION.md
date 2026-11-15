# owl-companion: source migration, integration pending

Original source: `apps/games/04-rive-interactives/owl-companion/` at `4f72ea86928666189b32f6f05c2c697a37341d06`.
Mechanical baseline: `ba3e7d4d0996849680d26e0ec16a1b559e600d08`; source tree `6335b42f6e6b414b0dc7eaf0e77e20e22b7b4a9b`.
All 27 current files retain the exact original Git blobs/modes. Owned historical paths, designs and WIP were retained; original complete history and source-to-extracted commit maps remain in private migration recovery. Copied generic helpers/tooling do not make another game's entire history part of this app.

This commit adds only generated-output exclusions and this provenance note. It changes no app behavior. The original host/files/save lifecycle remains source reference and needs a deliberate port to the new assembly. Source presence does not enable this app or establish server-backed save compatibility, agent operations, immersive-session behavior or complete build assets.

Existing configured checks passed in an isolated copy with the original sibling layout. Independent extraction checks are recorded privately. No original package test script exists; no test pass is claimed.

Dependency locks and tracked artwork/license notices remain authoritative inputs. Third-party dependencies keep their own licenses. Generated artifacts must be built and verified independently; do not copy a production bundle or user documents into this repository.

The mixed original Snake/Owl import-safety suite was split into the owning app repositories after extraction. The three original case bodies and assertions are unchanged; one remains in Snake, two now run in Owl. Owl gains an explicit pinned test runner. No application/runtime behavior changed.
