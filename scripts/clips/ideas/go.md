## build_deployment_and_supply_chain/build_deployment_and_supply_chain.md

- Reuse `source-edit-busts-the-install-layer` (devops) for §5 layer caching. Reuse `keep-serving-until-the-news-arrives` (backend) for §5 shutdown and §14 step 4.
- B `copy-only-the-go-binary` (§6.7). Copy the binary from the build stage to the runtime stage. The size ladder already shows the payoff.
- Still (§6.11). Draw an import tree beside a call graph. Group the 18 example findings as 1 with a call trace, 6 in imported packages, and 11 in required modules.

### Page faults

- §5 ladder gives 84 MB for Debian. §2 gives 78 MB base plus 8.9 MB binary, which rounds to 87 MB.
- §14 calls the drop from 1.21 GB to 11.4 MB "91x". At 1,000 MB/GB it is about 106x. The 91x figure fits §2's 1 GB to 11 MB.
- §8 says "Larger (libc statically included)" for `CGO_ENABLED=0`. §6.1 describes pure-Go replacements for the libc calls.
- §4.4 says "Same reachability analysis, from a built binary" and §6.11 says "runs the same analysis using the buildinfo embedded by the toolchain". Doubt: binary mode has less evidence than source mode. needs source.
- §12 calls `GOPROXY` "a comma-separated fallback chain" that "keeps building through an outage of your own proxy". Check which errors permit comma fallback. needs source.
- §6.6 says to use `toolchain go1.27.2` and "let `GOTOOLCHAIN` fetch exactly that". Check whether a newer local toolchain can still win. needs source.
- §6.4 and §10.6 attribute a missing VCS stamp to clone depth alone. needs source.

## case_studies/case_studies.md

No candidates. The page lists reading paths and already maps their dependencies.
