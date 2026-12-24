# Cryptography Fundamentals

**Module 20 — Phase 5: Systems & Security**

---

## 1. Concept Overview

Cryptography is the science of securing information by transforming it into an unreadable form, ensuring only authorized parties can read or verify it. At the systems engineering level, cryptography provides four fundamental security properties:

- **Confidentiality** — only intended recipients can read the data (encryption)
- **Integrity** — data has not been altered in transit or at rest (hashing, HMAC)
- **Authenticity** — data genuinely comes from the claimed sender (digital signatures, HMAC)
- **Non-repudiation** — the sender cannot later deny having sent the data (digital signatures)

Modern software systems depend on cryptographic primitives at every layer: TLS 1.3 securing HTTP traffic, Argon2id protecting stored passwords, HMAC authenticating API requests, and Ed25519/ECDSA signing JWTs and software releases. Understanding which primitive to use — and critically, which to avoid — separates engineers who build secure systems from those who build systems with subtle, catastrophic vulnerabilities.

**Scope of this module**: hash functions, symmetric encryption (AES-GCM), asymmetric encryption (RSA concepts), HMAC, Diffie-Hellman key exchange, salting and password hashing, digital signatures. The goal is interview-level depth plus the ability to implement correct primitives using Python's standard library.

---

## 2. Intuition

> A hash function is a fingerprint machine: feed in a document and it prints a unique 32-byte thumbprint. The same document always gives the same thumbprint. No two different documents should ever give the same thumbprint. And you can never reconstruct the document from the thumbprint alone.

**Mental model — the lockbox analogy for asymmetric encryption:**
Public key = a padlock you hand out freely. Anyone can snap it shut (encrypt). Only you hold the key (private key) that opens it (decrypt). For digital signatures, it is reversed: you seal the envelope with your private key, and anyone with your public key can verify the seal is yours — but no one else can forge it.

**Why it matters:**
- The 2013 Adobe breach exposed 153 million accounts whose passwords were *encrypted* with 3DES in ECB mode rather than hashed, so identical passwords produced identical ciphertext and the plaintext password hints stored beside them finished the job
- The 2012 LinkedIn breach stored passwords with unsalted SHA-1; attackers cracked 90% within days
- OWASP ranks "Cryptographic Failures" as A04:2025 — the fourth most critical web application risk class
- Every TLS connection, every password verification, every signed JWT, every encrypted S3 bucket relies on the primitives covered here

**Key insight:** Cryptography does not eliminate risk; it transforms risk. A system using AES-256-GCM correctly is only as secure as its key management. The most common real-world cryptographic failures are not mathematical breaks — they are implementation mistakes: missing authentication, reused IVs, weak key derivation, and timing-vulnerable comparisons.

---

## 3. Core Principles

### Kerckhoffs's Principle
Security must rest entirely in the key, not in the secrecy of the algorithm. Public algorithms (AES, RSA, SHA-256) are better than obscure ones because they have been analyzed by thousands of cryptographers. "Security through obscurity" is not security.

### The One-Way Property (Hash Functions)
A cryptographic hash H(m) must be:
- **Preimage resistant**: given H(m), it is computationally infeasible to find m
- **Second-preimage resistant**: given m and H(m), it is computationally infeasible to find m' ≠ m where H(m') = H(m)
- **Collision resistant**: it is computationally infeasible to find any pair m, m' where H(m) = H(m')

### Avalanche Effect
Changing a single bit in the input produces approximately half the output bits flipping. This means similar inputs produce wildly different hashes — a property that prevents partial information leakage. SHA-256("hello") and SHA-256("Hello") share no obvious relationship.

### The Key Exchange Problem
Symmetric encryption is fast and secure but requires both parties to share a secret key. How do you share a secret over an insecure channel? This is the key exchange problem, solved by Diffie-Hellman and its elliptic curve variant (ECDH).

### Authenticated Encryption
Encryption alone provides confidentiality but not integrity. An attacker may not be able to read your ciphertext, but they might be able to flip bits in a predictable way (bit-flipping attacks on CBC mode). Authenticated Encryption with Associated Data (AEAD) — exemplified by AES-GCM — combines encryption with an authentication tag so any tampering is detected.

### The Cost Factor Principle for Password Hashing
General-purpose hash functions (SHA-256) execute in microseconds, allowing billions of guesses per second on GPU hardware. Password hash functions (Argon2id, scrypt, bcrypt) are intentionally slow, and the modern ones are also **memory-hard** so a GPU cannot amortize the cost across thousands of cores. Argon2id at OWASP's floor of m=19456 (19 MiB), t=2, p=1 forces every guess to allocate 19 MiB; bcrypt at cost 12 takes approximately 200–300 ms per hash. Either makes brute-force attacks economically prohibitive.

---

## 4. Types / Architectures / Strategies

### 4.1 Hash Functions

| Function | Output Size | Status | Use Case |
|----------|------------|--------|----------|
| MD5 | 128 bits (16 bytes) | BROKEN — collisions in seconds on a laptop | Non-security checksums only |
| SHA-1 | 160 bits (20 bytes) | BROKEN — SHAttered collision 2017, chosen-prefix 2019 | Never; NIST disallows it after 2030 |
| SHA-256 | 256 bits (32 bytes) | Secure | Integrity, signatures, HMAC |
| SHA-384 | 384 bits (48 bytes) | Secure | Higher security margin |
| SHA-512 | 512 bits (64 bytes) | Secure | When 256 bits is insufficient |
| SHA3-256 | 256 bits (32 bytes) | Secure | SHA-256 alternative (Keccak sponge) |
| BLAKE3 | 256 bits default | Secure, very fast | Performance-critical hashing |

SHA-256 properties: deterministic, one-way, 2^128 resistance to birthday attacks (birthday bound), 256-bit output = 32 bytes = 64 hex characters.

**The idea behind it.** "A hash with `n` output bits does not survive `2^n` guesses before a collision shows up — it survives only about `sqrt(2^n)` = `2^(n/2)`, because a collision only needs *any two* of your hashes to match, not a match against one specific target."

That square root is why the table's "output size" column is really a "half this number" column. Preimage resistance (find an input hashing to *this* value) is the full `2^n`; collision resistance (find *any* two inputs that agree) is `2^(n/2)`, and collision resistance is what signatures and certificates depend on.

| Symbol | What it actually is |
|--------|---------------------|
| `n` | Hash output size in bits. 128 for MD5, 160 for SHA-1, 256 for SHA-256 |
| `2^n` | Size of the output space — how many distinct digests exist |
| `sqrt(2^n)` | The birthday bound. Equals `2^(n/2)` exactly, since `sqrt(2^n) = 2^(n/2)` |
| "birthday" | Named for the party paradox: 23 people give a shared-birthday coin flip, not 183 |

<!-- clip each-new-one-meets-all-before -->

**Walk one example with real numbers.** Attacker hashes at 10^12 (one trillion) candidates per second:

```
  algorithm    n     2^n (preimage)   2^(n/2) (collision)   time at 1e12 hashes/sec
  ---------------------------------------------------------------------------------
  MD5         128    3.4e38           2^64  = 1.8e19        213 days
  SHA-1       160    1.5e48           2^80  = 1.2e24        38,309 years
  SHA-256     256    1.2e77           2^128 = 3.4e38        1.08e19 years

  Why MD5 and SHA-1 are marked BROKEN above is worse than this table:
    cryptanalysis beat the birthday bound outright.
    SHAttered (2017) forged a SHA-1 collision in ~2^63.1 work, not 2^80
      -> 2^63.1 / 1e12 = 114 days of brute force equivalent
      -> a 2^80 -> 2^63.1 shortcut = 122,000x cheaper than the bound predicts
```

**Why the halving is the whole story.** SHA-256's 256-bit output does not buy 256 bits of collision safety — it buys 128, which is exactly why 128 is the industry's security floor and why nobody ships a 128-bit-output hash. Run the same arithmetic on MD5 and its 128-bit output collapses to a 64-bit collision bound: 213 days of commodity brute force even before any cryptanalytic shortcut. The lesson generalizes — whenever a scheme's security rests on "no two values collide," halve the bit count before judging it.

### 4.2 Symmetric Encryption

**AES (Advanced Encryption Standard):**
- Block cipher: encrypts 128-bit (16-byte) blocks
- Key sizes: 128-bit (16 bytes), 192-bit (24 bytes), 256-bit (32 bytes)
- AES-256 = 14 rounds of substitution-permutation operations
- Requires a mode of operation for data longer than one block

**Stated plainly.** "A key of `n` bits has `2^n` possible values, and every extra bit *doubles* the search — so 'twice as long' is not twice as hard, it is astronomically harder."

Key length is the one place in engineering where a small linear change buys an exponential result, and it is why the jump from DES's 56 bits to AES's 128 ended the brute-force conversation permanently rather than merely postponing it.

| Symbol | What it actually is |
|--------|---------------------|
| `n` | Key length in bits. DES 56, AES-128 is 128, AES-256 is 256 |
| `2^n` | Key space — the number of keys an exhaustive search must try |
| `2^n / 2` | Expected work: on average you find the key halfway through |
| `R` | Keys tested per second by the attacker's hardware |
| `2^n / (2R)` | Expected seconds to crack |

**Walk one example with real numbers.** Attacker rate `R` = 10^12 keys/sec (a large GPU farm):

```
  DES, n = 56
    key space   2^56  = 72,057,594,037,927,936        (7.2e16)
    full sweep  7.2e16 / 1e12 = 72,058 sec            = 20.0 hours
    expected    half that                             = 10.0 hours

  AES, n = 128
    key space   2^128 = 3.4e38
    full sweep  3.4e38 / 1e12 = 3.4e26 sec            = 1.08e19 years
    expected    half that                             = 5.39e18 years

  Compare the two sweeps:
    20 hours              vs    10,800,000,000,000,000,000 years
    same machine, same rate, 72 more bits

  Sanity anchor: the universe is ~1.38e10 years old.
    1.08e19 / 1.38e10 = 781,000,000 universe lifetimes for ONE AES-128 key.
```

**Why 56 bits was doomed and 128 is not "just bigger."** DES's 56-bit key was already marginal when it shipped and fell to purpose-built hardware in 1998; at today's rates it is a coffee break. But no rate improvement rescues an attacker at 128 bits — buying a million times more hardware turns 1.08e19 years into 1.08e13 years, still ~780 times the age of the universe. This is why real attacks on AES never target the key space: they target nonce reuse, key reuse, side channels, or the human who typed the passphrase. When you see AES-256 recommended over AES-128, the motive is post-quantum margin (Grover's algorithm square-roots the search to `2^(n/2)`, turning 128 into 64), not any classical weakness.

**Modes of Operation:**

| Mode | Authentication | Parallelizable | Notes |
|------|---------------|---------------|-------|
| ECB | No | Yes | BROKEN — identical blocks produce identical ciphertext |
| CBC | No | Decrypt only | Bit-flipping attacks; padding oracle vulnerabilities |
| CTR | No | Yes | Turns AES into a stream cipher |
| GCM | Yes (AEAD) | Yes | Recommended default; 128-bit authentication tag |
| CCM | Yes (AEAD) | No | Lower-memory environments |

**Use AES-256-GCM as the default symmetric cipher.** It provides both confidentiality and integrity. Requires a unique 96-bit (12-byte) nonce/IV per encryption operation with the same key. Reusing a nonce with the same key catastrophically breaks GCM security.

### 4.3 Asymmetric Encryption (Public-Key Cryptography)

**RSA:**
- Key generation: choose two large primes p, q; n = p*q; e = 65537 (standard); d = modular inverse of e
- Encrypt: c = m^e mod n; Decrypt: m = c^d mod n
- Security: based on hardness of factoring large integers
- RSA-2048 key = 2048 bits; RSA-4096 for long-term security
- Slow with the private key: RSA-2048 decryption ~0.3 ms, about 40 times the cost of encryption (OpenSSL 4.1 on an Apple M5); used to encrypt small payloads (symmetric keys)
- Hybrid encryption: use RSA to exchange an AES key, then AES for bulk data

**What the formula is telling you.** "Raise the message to a public power and wrap it around a modulus; raise the result to the matching private power and it wraps all the way back to the original — because the two exponents were built to cancel each other modulo `phi(n)`."

The `mod n` is what makes it one-way. Ordinary exponentiation is easy to invert by taking a root, but wrapping around a modulus scrambles the ordering, so recovering `m` from `m^e mod n` requires knowing `d`, and finding `d` requires factoring `n` back into `p` and `q`.

| Symbol | What it actually is |
|--------|---------------------|
| `p`, `q` | Two secret large primes. Real RSA-2048: ~1024 bits each |
| `n` | `p*q`. Public. The wrap-around point for every operation |
| `phi(n)` | `(p-1)*(q-1)`. Count of numbers below `n` sharing no factor with it. Secret |
| `e` | Public exponent. Almost always 65537 — small, odd, fast to exponentiate |
| `d` | Private exponent. The number with `e*d mod phi(n) = 1`. Secret |
| `m^e mod n` | Encryption. Also signature *verification* |
| `c^d mod n` | Decryption. Also signature *creation* |

**Walk one example with real numbers.** Toy primes so every step fits on a line — message `m` = 65:

```
  KEYGEN
    p = 61, q = 53
    n    = 61 * 53         = 3233        <- public modulus
    phi  = 60 * 52         = 3120        <- secret
    e    = 17                            <- public, coprime to 3120
    d    = 17^-1 mod 3120  = 2753        <- secret
    check: 17 * 2753 = 46801 = 15 * 3120 + 1  -> 46801 mod 3120 = 1  OK

  ENCRYPT   c = m^e mod n = 65^17 mod 3233
    65^17 has 31 digits, so nobody computes it directly.
    Square-and-multiply, reducing mod 3233 at every step:
        65^1  =                        65
        65^2  = 65*65     = 4225   ->  992
        65^4  = 992*992             -> 1232
        65^8  = 1232*1232           -> 1547
        65^16 = 1547*1547           ->  789
      17 = 16 + 1, so 65^17 = 65^16 * 65^1
        789 * 65 = 51285 = 15*3233 + 2790   ->  c = 2790

  DECRYPT   m = c^d mod n = 2790^2753 mod 3233 = 65        <- back to the start
```

**Why the modulus is the entire security argument.** Notice the encrypt step never got large: four squarings and one multiplication handled an exponent of 17, and the same trick handles 65537 in 16 squarings plus one multiply. Modular exponentiation is cheap in both directions — *if you know the exponent*. An attacker holds `n` = 3233, `e` = 17 and `c` = 2790, and to get `d` must recover `phi` = 3120, which requires splitting 3233 into 61 x 53. At this size that is trivial. At RSA-2048, `n` is a 617-digit number and no published algorithm factors it, which is also why RSA-1024 was retired: factoring records crept up on it. This is the same reason ECC wins on size — the elliptic-curve discrete log has no comparably good sub-exponential attack, so a 256-bit ECC key matches a 3072-bit RSA key.

**Elliptic Curve Cryptography (ECC):**
- Security based on elliptic curve discrete logarithm problem
- 256-bit ECDSA key ≈ 3072-bit RSA key in security level
- X25519 key exchange ~0.02 ms vs ~0.3 ms for an RSA-2048 private-key operation, about 18x faster (OpenSSL 4.1 on an Apple M5)
- Curve25519 / X25519 is the modern recommendation for key exchange
- NIST P-256 (secp256r1) widely used in TLS and WebAuthn. For US national security systems, NSA's CNSA 1.0 (2015, the Suite B replacement) allows only P-384, and CNSA 2.0 (2022) moves to ML-KEM-1024 and ML-DSA-87

### 4.4 HMAC (Hash-based Message Authentication Code)

HMAC provides both integrity and authenticity using a shared secret key:

```
HMAC(K, m) = H((K XOR opad) || H((K XOR ipad) || m))
```

Where ipad = 0x36 repeated, opad = 0x5C repeated, || = concatenation.

Why not just H(K || m)? Because SHA-2 is vulnerable to **length extension attacks**: given H(K || m), an attacker can compute H(K || m || extra_data) without knowing K. The nested construction of HMAC prevents this.

**Common uses**: API request authentication (AWS Signature v4), JWT HS256 tokens, webhook signature verification.

### 4.5 Diffie-Hellman Key Exchange

Two parties (Alice and Bob) agree on a shared secret without ever transmitting it:

1. Public parameters: large prime p and generator g (both public)
2. Alice picks secret a, sends g^a mod p to Bob
3. Bob picks secret b, sends g^b mod p to Alice
4. Alice computes (g^b)^a mod p = g^ab mod p
5. Bob computes (g^a)^b mod p = g^ab mod p
6. Both arrive at the same shared secret g^ab mod p

An eavesdropper sees g^a and g^b but cannot compute g^ab without solving the discrete logarithm problem.

<!-- clip two-secrets-one-key -->

**ECDH**: same concept over elliptic curves; 256-bit keys instead of 2048-bit; about 7x faster (X25519 against ffdh2048, OpenSSL 4.1 on an Apple M5).

### 4.6 Password Hashing and Salting

A **salt** is a random value (typically 16–32 bytes) generated per user and stored alongside the hash. Before hashing, the salt is concatenated with the password:

```
stored = bcrypt_hash(salt + password)  # bcrypt embeds salt in output
```

**Why salting is essential:**
- Without salt: an attacker precomputes H("password123") once and checks it against all rows in a stolen database
- Rainbow table attack: precomputed chains of hash→input mappings cover billions of common passwords
- With salt: the attacker must compute H(salt + "password123") separately for each row; precomputation is impossible
- bcrypt, scrypt, Argon2 all include automatic salting and are intentionally slow

**Current parameters (OWASP Password Storage Cheat Sheet).** Pick the first one your platform supports:

| Algorithm | Parameters | Notes |
|-----------|-----------|-------|
| **Argon2id** | m=19456 (19 MiB), t=2, p=1 | The default choice. Equivalent settings: m=47104/t=1/p=1 or m=12288/t=3/p=1 |
| scrypt | N=2^17 (128 MiB), r=8, p=1 | Use when Argon2id is unavailable |
| bcrypt | cost >= 10, as high as your verification latency allows | Input limit **72 bytes**: older libraries cut the rest without a word, the Python `bcrypt` package raises `ValueError`. For longer passwords, take HMAC-SHA384 with a secret pepper, encode it as base64 (64 characters), then use bcrypt. The raw digest can hold a zero byte, and bcrypt stops there |
| PBKDF2-HMAC-SHA256 | 600,000 iterations | FIPS-140 compliant fallback; PBKDF2-HMAC-SHA512 needs 220,000 |

**PBKDF2** (Password-Based Key Derivation Function 2) applies HMAC-SHA256 repeatedly for a configurable iteration count and is the only one of the four in Python's standard library (`hashlib.pbkdf2_hmac`). It is not memory-hard, so it is the weakest of the four against GPU and ASIC attackers — reach for it when a FIPS boundary or a no-dependencies constraint rules out Argon2id.

### 4.7 Digital Signatures

A digital signature provides authenticity and non-repudiation:

- **Sign**: `signature = sign(private_key, message)`
- **Verify**: `verify(public_key, message, signature)` returns true or false

The formula "encrypt the hash with the private key" fits textbook RSA only. ECDSA and Ed25519 encrypt nothing.

Properties:
- Only the private key holder can create a valid signature
- Anyone with the public key can verify
- The math works on a hash of the message, so a large message costs no more than hashing it
- Non-repudiation: the signer cannot deny signing (unlike HMAC, where any party with the shared key could have generated it)

Common algorithms: Ed25519 (the default for new systems — fast, deterministic, hard to mis-implement), ECDSA (elliptic curve, required where a NIST curve is mandated), RSA-PSS (RSA with probabilistic padding, for RSA estates).

### 4.8 Post-Quantum Cryptography

Every asymmetric primitive above — RSA, ECDH, ECDSA, Ed25519 — falls to Shor's algorithm on a sufficiently large quantum computer. Symmetric primitives do not: Grover's algorithm only square-roots the search, so AES-256 keeps a 128-bit margin and SHA-384/SHA-512 keep theirs. The exposure is therefore entirely in key exchange and signatures, and "harvest now, decrypt later" makes it a *present* risk for anything that must stay confidential past the 2030s.

NIST published the first post-quantum standards in **August 2024** and selected a fifth algorithm, HQC, on **11 March 2025**:

| Standard | Algorithm | Based on | Replaces |
|----------|-----------|----------|----------|
| **FIPS 203** | ML-KEM (Kyber) | Module lattices | RSA / ECDH key exchange |
| **FIPS 204** | ML-DSA (Dilithium) | Module lattices | RSA / ECDSA signatures |
| **FIPS 205** | SLH-DSA (SPHINCS+) | Hash functions only | Signatures where lattice hardness is too new an assumption |
| draft ~2026, final 2027 | HQC (Hamming Quasi-Cyclic) | Error-correcting codes | Backup KEM for ML-KEM — a non-lattice hedge |
| FIPS 206 (in development) | FN-DSA (Falcon) | NTRU lattices, FFT-based signing | Signatures where ML-DSA's size is too large |

**Why a fifth algorithm, and why a code-based one.** Two of the three published standards rest on the same hardness assumption: ML-KEM and ML-DSA are both module-lattice schemes, so a structural break in lattices would take out key exchange and the primary signature scheme in one stroke. SLH-DSA hedges the signature side with nothing but hash functions; HQC hedges the *key-exchange* side with error-correcting codes, a family that has been studied in information security for decades. It is not a replacement — ML-KEM stays the primary recommendation and is the one in CNSA 2.0 — and it costs more: HQC's keys and ciphertexts are larger and it needs more compute than ML-KEM. You deploy ML-KEM now; HQC exists so that a lattice break is a migration rather than a catastrophe.

**FN-DSA (Falcon) and why it is a separate standard.** ML-DSA's weakness is size. FN-DSA, the
Falcon-based scheme NIST is standardizing as FIPS 206, signs over NTRU lattices with a fast-Fourier
sampler and produces much smaller output:

| Scheme (NIST level 1-2) | Public key | Signature | Sign path |
|-------------------------|------------|-----------|-----------|
| Ed25519 (classical) | 32 B | 64 B | Integer |
| FN-DSA-512 (Falcon-512) | 897 B | 666 B | Floating-point Gaussian sampling |
| ML-DSA-44 | 1,312 B | 2,420 B | Integer |

The cost is implementation risk on the signing side: Falcon's sampler uses double-precision floating
point, which is hard to make constant-time and to run identically on every CPU, so a careless signer
leaks key bits through timing. Verification is integer-only and simple. That profile suits
certificate chains and firmware images, which are signed rarely in controlled environments and
verified everywhere, where every byte counts.

**Migration deadlines (NIST IR 8547).** The initial public draft of NIST IR 8547 (November 12, 2024)
sets the schedule for retiring quantum-vulnerable algorithms in federal systems, and most compliance
programs follow it:

| Algorithm family | Security strength | Status |
|------------------|-------------------|--------|
| RSA, ECDSA signatures | 112-bit (RSA-2048, 224-bit curves) | Deprecated after 2030, disallowed after 2035 |
| RSA, ECDSA, EdDSA signatures | 128-bit and above (RSA-3072, P-256, Ed25519) | Disallowed after 2035 |
| ECDH, finite-field DH, RSA key establishment | 112-bit | Deprecated after 2030, disallowed after 2035 |
| ECDH, finite-field DH, RSA key establishment | 128-bit and above | Disallowed after 2035 |

*Deprecated* means still usable with accepted risk; *disallowed* means no longer allowed. The draft
replaces SP 800-57's earlier plan to disallow 112-bit public-key schemes on January 1, 2031 with a
deprecation, so organizations can move once, straight to post-quantum algorithms. The practical
reading: RSA-2048 certificates and keys should be gone by the end of 2030, and every classical
public-key primitive by 2035.

The deployed pattern is **hybrid**: run a classical and a post-quantum key exchange and concatenate both shared secrets into the KDF, so the session stays safe if either one holds. RFC 10024 (Standards Track, August 2026) defines three TLS 1.3 hybrid groups: `X25519MLKEM768` (codepoint 0x11EC, the only one marked Recommended in the IANA registry), `SecP256r1MLKEM768`, and `SecP384r1MLKEM1024`. `X25519MLKEM768` pairs X25519 ECDH with ML-KEM-768, and the cost is bytes: the client key share is 1,216 bytes (1,184 B ML-KEM encapsulation key plus 32 B X25519) against 32 bytes for plain X25519, and the server share is 1,120 bytes (1,088 B ML-KEM ciphertext plus 32 B X25519).

It is the default first choice on both ends of the connection, not only in browsers:

| Stack | Default behaviour |
|-------|-------------------|
| Chrome, Firefox | offer `X25519MLKEM768` in every TLS 1.3 handshake |
| OpenSSL 3.5+ (April 2025) | default client keyshares are `X25519MLKEM768` and `X25519`; hybrid groups preferred |
| Go 1.24+ `crypto/tls` | `X25519MLKEM768` enabled when `Config.CurvePreferences` is nil; `GODEBUG=tlsmlkem=0` turns it off |
| JDK 27 JSSE (JEP 527, GA 2026-09-15) | TLS 1.3 clients send `X25519MLKEM768` and `x25519` key shares unless `jdk.tls.namedGroups` or `SSLParameters.setNamedGroups` overrides the list |

Signatures are migrating more slowly because certificate chains carry every signature in the path and an ML-DSA-44 signature is 2,420 bytes against Ed25519's 64. Library support lands ahead of the certificate ecosystem: Go 1.27 adds a `crypto/mldsa` package (FIPS 204), ML-DSA keys in `crypto/x509`, and the `MLDSA44`, `MLDSA65`, and `MLDSA87` signature schemes in TLS 1.3.

Practical guidance: use AES-256 (not AES-128) and SHA-384 or better for anything with a long confidentiality horizon, prefer a hybrid TLS group where your stack offers one, and inventory where long-lived RSA/ECDSA keys are baked into firmware or root certificates — those are the migrations with multi-year lead times.

---

## 5. Architecture Diagrams

### Hash Function Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Input message<br/>any size"]) --> B["SHA-256<br/>64 rounds of mixing"]
    B --> C(["Fixed digest<br/>32 bytes = 256 bits"])

    class A io
    class B mathOp
    class C train
```

SHA-256 compresses any-length input into a fixed 32-byte digest through 64 mixing rounds; flipping a single input bit changes roughly half the output bits (the avalanche effect), so similar inputs never produce similar hashes.

### Symmetric Encryption (AES-256-GCM)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph ENC["Encryption"]
        direction LR
        P(["Plaintext"]) --> AG["AES-256-GCM<br/>Encrypt"]
        K1(["32-byte key"]) --> AG
        N1(["12-byte nonce<br/>unique per message"]) --> AG
        AG --> CT(["Ciphertext + tag<br/>+ nonce"])
    end

    subgraph DEC["Decryption"]
        direction LR
        CT2(["Ciphertext + tag<br/>+ nonce + key"]) --> AGD["AES-256-GCM<br/>Decrypt"]
        AGD -->|"tag valid"| PT(["Plaintext"])
        AGD -.->|"tag invalid"| ERR(["Authentication Failed<br/>exception"])
    end

    class P,K1,N1,CT2 io
    class AG,AGD mathOp
    class CT,PT train
    class ERR lossN
```

AES-256-GCM binds encryption to a 16-byte authentication tag; decryption verifies that tag before releasing any plaintext, so tampered ciphertext fails closed with an exception instead of returning corrupted data.

### Asymmetric Key Exchange + Hybrid Encryption

```mermaid
sequenceDiagram
    participant A as Alice
    participant B as Bob

    Note over A: RSA key pair<br/>pub_A, priv_A
    Note over B: RSA key pair<br/>pub_B, priv_B

    B->>A: Bob's public key pub_B<br/>(key directory or cert)
    Note over A: Generate random<br/>AES-256 key K
    Note over A: encrypted_K = RSA_encrypt(pub_B, K)

    A->>B: encrypted_K + AES-GCM(K, data)

    Note over B: K = RSA_decrypt(priv_B, encrypted_K)
    Note over B: data = AES-GCM_decrypt(K, ciphertext)
```

Bob shares his RSA public key; Alice generates a one-time AES-256 key, wraps it with Bob's public key, and sends it alongside the AES-GCM-encrypted payload — hybrid encryption gets RSA's key-distribution benefit without paying RSA's cost for bulk data.

### HMAC Construction

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    K(["Key K<br/>padded to block size"])

    K --> IP["XOR ipad<br/>0x36 repeated"]
    IP --> CC1["Concat with<br/>message"]
    CC1 --> H1["Hash function"]
    H1 --> IH(["Inner hash"])

    K --> OP["XOR opad<br/>0x5C repeated"]
    IH --> CC2["Concat with<br/>inner hash"]
    OP --> CC2
    CC2 --> H2["Hash function"]
    H2 --> OUT(["HMAC output"])

    class K io
    class IP,OP,CC1,CC2,H1,H2 mathOp
    class IH,OUT train
```

HMAC nests two hash passes — an inner hash over (K XOR ipad) concatenated with the message, then an outer hash over (K XOR opad) concatenated with that inner hash — which is what defeats the length-extension attacks that break a naive H(key || message) construction.

### Diffie-Hellman Key Exchange

```mermaid
sequenceDiagram
    participant A as Alice
    participant B as Bob

    Note over A,B: Public knowledge: prime p, generator g

    Note over A: secret a (random)
    Note over B: secret b (random)

    A->>B: A = g^a mod p
    B->>A: B = g^b mod p

    Note over A: shared = B^a mod p<br/>= g^(ab) mod p
    Note over B: shared = A^b mod p<br/>= g^(ab) mod p

    Note over A,B: Both derive the SAME secret.<br/>An eavesdropper sees g^a and g^b<br/>but cannot compute g^(ab) mod p<br/>without the discrete logarithm.
```

Alice and Bob each combine their own secret with the other's public value to land on the same shared key g^(ab) mod p; an eavesdropper who intercepts g^a and g^b cannot derive it without solving the discrete logarithm problem.

### Password Storage Evolution

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph G1["BROKEN: Plain text"]
        direction LR
        A1(["Store password123<br/>as-is"]) --> B1{"DB leaked?"}
        B1 -->|"yes"| C1(["Instant compromise<br/>of every account"])
    end

    subgraph G2["BROKEN: Plain SHA-256"]
        direction LR
        A2(["SHA256 of password123<br/>no salt"]) --> B2{"DB leaked?"}
        B2 -->|"yes"| C2(["Rainbow table<br/>cracks in seconds"])
    end

    subgraph G3["BROKEN: SHA-256 plus salt"]
        direction LR
        A3(["SHA256 of salt + password<br/>still a fast hash"]) --> B3{"DB leaked?"}
        B3 -->|"yes"| C3(["GPU: 22B SHA-256/sec<br/>still brute-forceable"])
    end

    subgraph G4["CORRECT: slow hash plus salt"]
        direction LR
        A4(["Argon2id, bcrypt cost 12<br/>or PBKDF2 600k iterations"]) --> B4{"DB leaked?"}
        B4 -->|"yes"| C4(["GPU: ~1,400 bcrypt/sec<br/>economically infeasible"])
    end

    class A1,A2,A3,A4 io
    class B1,B2,B3,B4 mathOp
    class C1,C2,C3 lossN
    class C4 train
```

Four generations of the same design decision: each stage keeps the hashing step fast enough to be convenient until the database leaks, at which point only intentional slowness (Argon2id, bcrypt or PBKDF2) keeps a GPU-armed attacker from cracking every account.

### TLS 1.3 Handshake (where crypto primitives converge)

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>S: ClientHello: supported ciphers, key share
    S-->>C: ServerHello: chosen cipher, key share
    Note over C,S: ECDH X25519 - both sides<br/>compute the shared secret

    S-->>C: Certificate, CertVerify, Finished
    Note over S: Signed with the server's<br/>private key

    C->>S: Finished
    Note over C: HMAC of the<br/>handshake transcript

    Note over C,S: Encrypted application data<br/>via AES-256-GCM

    Note over C,S: Primitives: ECDH (key exchange),<br/>ECDSA/RSA (certificates), HKDF-SHA384<br/>(session keys), AES-256-GCM (bulk data)
```

TLS 1.3 completes a full handshake in one round trip: ECDH X25519 derives the shared secret, the server's certificate is verified with a digital signature, and each Finished message is authenticated with an HMAC of the transcript before bulk data moves under AES-256-GCM.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Hash Functions with hashlib

```python
import hashlib
import secrets
import time

# SHA-256: 256-bit (32-byte) output
message = b"Hello, World!"
digest = hashlib.sha256(message).digest()       # bytes, 32 bytes
hex_digest = hashlib.sha256(message).hexdigest() # string, 64 hex chars

print(f"SHA-256 output length: {len(digest)} bytes = {len(digest)*8} bits")
print(f"Hex representation: {hex_digest}")

# Avalanche effect demonstration
msg1 = b"Hello, World!"
msg2 = b"Hello, World."   # only last char changed

h1 = hashlib.sha256(msg1).hexdigest()
h2 = hashlib.sha256(msg2).hexdigest()

# Count differing bits
bits1 = bin(int(h1, 16))[2:].zfill(256)
bits2 = bin(int(h2, 16))[2:].zfill(256)
differing = sum(b1 != b2 for b1, b2 in zip(bits1, bits2))
print(f"Changed 1 byte. Differing output bits: {differing}/256 (~{differing/256*100:.0f}%)")
# Output: approximately 128 bits differ (50% of output flips)

# Multiple SHA variants
data = b"system design"
algos = {
    "md5":     hashlib.md5(data).hexdigest(),     # 32 hex = 16 bytes (DO NOT USE for security)
    "sha1":    hashlib.sha1(data).hexdigest(),     # 40 hex = 20 bytes (DO NOT USE for security)
    "sha256":  hashlib.sha256(data).hexdigest(),   # 64 hex = 32 bytes
    "sha384":  hashlib.sha384(data).hexdigest(),   # 96 hex = 48 bytes
    "sha512":  hashlib.sha512(data).hexdigest(),   # 128 hex = 64 bytes
    "sha3_256": hashlib.sha3_256(data).hexdigest(),# 64 hex = 32 bytes (Keccak)
    "blake2b": hashlib.blake2b(data).hexdigest(),  # 128 hex = 64 bytes
}
for algo, digest in algos.items():
    print(f"{algo:10s}: {len(digest)//2:3d} bytes  {digest[:16]}...")

# Streaming hash for large files (memory-efficient)
def sha256_file(filepath: str) -> str:
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()
```

### 6.2 HMAC for Message Authentication

```python
import hmac
import hashlib
import secrets
import base64

# Generate a secure 32-byte shared secret key
secret_key = secrets.token_bytes(32)  # 256-bit key

# Sign a message
message = b"user_id=42&amount=100&currency=USD"
mac = hmac.new(secret_key, message, hashlib.sha256).digest()
mac_hex = mac.hex()
print(f"HMAC-SHA256 (32 bytes): {mac_hex}")

# Verify a message — CRITICAL: use hmac.compare_digest, NOT ==
def verify_hmac(key: bytes, message: bytes, received_mac: bytes) -> bool:
    expected = hmac.new(key, message, hashlib.sha256).digest()
    # hmac.compare_digest performs constant-time comparison
    # prevents timing attacks where attacker learns partial information
    # from how long the comparison takes
    return hmac.compare_digest(expected, received_mac)

# Correct verification
is_valid = verify_hmac(secret_key, message, mac)
print(f"Valid signature: {is_valid}")  # True

# Tampered message
tampered = b"user_id=42&amount=999&currency=USD"
is_tampered_valid = verify_hmac(secret_key, tampered, mac)
print(f"Tampered message valid: {is_tampered_valid}")  # False

# Webhook signature pattern (similar to GitHub, Stripe)
def create_webhook_signature(payload: bytes, secret: bytes) -> str:
    mac = hmac.new(secret, payload, hashlib.sha256).hexdigest()
    return f"sha256={mac}"

def verify_webhook_signature(payload: bytes, secret: bytes, header: str) -> bool:
    expected = create_webhook_signature(payload, secret)
    return hmac.compare_digest(expected, header)

webhook_secret = secrets.token_bytes(32)
payload = b'{"event": "payment.succeeded", "amount": 100}'
sig_header = create_webhook_signature(payload, webhook_secret)
print(f"Webhook signature: {sig_header[:30]}...")
print(f"Verified: {verify_webhook_signature(payload, webhook_secret, sig_header)}")
```

### 6.3 Password Hashing with PBKDF2-HMAC

```python
import hashlib
import secrets
import base64
import time

# PBKDF2-HMAC: the standard library equivalent of bcrypt/Argon2
# OWASP Password Storage Cheat Sheet: 600,000 iterations for PBKDF2-HMAC-SHA256

ITERATIONS = 600_000   # OWASP-recommended iteration count
SALT_LENGTH = 32       # 256-bit random salt
DK_LENGTH   = 32       # 256-bit derived key output

def hash_password(password: str) -> dict:
    """Hash a password securely. Returns dict with all fields needed for verification."""
    salt = secrets.token_bytes(SALT_LENGTH)
    
    start = time.perf_counter()
    dk = hashlib.pbkdf2_hmac(
        hash_name="sha256",
        password=password.encode("utf-8"),
        salt=salt,
        iterations=ITERATIONS,
        dklen=DK_LENGTH,
    )
    elapsed_ms = (time.perf_counter() - start) * 1000
    
    return {
        "algorithm": "pbkdf2_hmac_sha256",
        "iterations": ITERATIONS,
        "salt": base64.b64encode(salt).decode(),
        "hash": base64.b64encode(dk).decode(),
        "time_ms": elapsed_ms,
    }

def verify_password(password: str, stored: dict) -> bool:
    """Verify a password against a stored hash record."""
    salt = base64.b64decode(stored["salt"])
    expected_hash = base64.b64decode(stored["hash"])
    
    dk = hashlib.pbkdf2_hmac(
        hash_name="sha256",
        password=password.encode("utf-8"),
        salt=salt,
        iterations=stored["iterations"],
        dklen=len(expected_hash),
    )
    # Constant-time comparison — same timing whether 1 byte or all bytes match
    return hmac.compare_digest(dk, expected_hash)

# Demo
import hmac

stored = hash_password("mysecretpassword")
print(f"Hash record: algorithm={stored['algorithm']}, iterations={stored['iterations']}")
print(f"Salt (b64): {stored['salt'][:20]}...")
print(f"Hash (b64): {stored['hash'][:20]}...")
print(f"Time to hash: {stored['time_ms']:.1f} ms")

print(f"\nCorrect password: {verify_password('mysecretpassword', stored)}")  # True
print(f"Wrong password:   {verify_password('wrongpassword', stored)}")      # False

# Two different users with the SAME password get DIFFERENT stored hashes
# because each has a unique random salt
stored2 = hash_password("mysecretpassword")
print(f"\nSame password, different hashes:")
print(f"  User 1: {stored['hash'][:20]}...")
print(f"  User 2: {stored2['hash'][:20]}...")
print(f"  Identical: {stored['hash'] == stored2['hash']}")  # False
```

### 6.4 Deriving Multiple Keys from a Single Secret (HKDF)

Section 6.3 hardened a low-entropy human password with PBKDF2. A high-entropy secret (an ECDH shared secret) needs the opposite treatment — no iteration cost, just a clean split into independent keys:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Key material"]) --> B{"Already high-entropy?<br/>e.g. ECDH shared secret"}
    B -->|"No: human password"| C["PBKDF2 / bcrypt / Argon2"]
    C --> D["Add computational cost<br/>600k+ iterations"]
    D --> E(["Brute-force-resistant hash"])
    B -->|"Yes: 32+ random bytes"| F["HKDF"]
    F --> G["Extract + Expand<br/>RFC 5869"]
    G --> H(["Independent session keys"])

    class A io
    class B mathOp
    class C,D frozen
    class F,G mathOp
    class E,H train
```

Low-entropy input needs PBKDF2/bcrypt/Argon2 to add brute-force cost; already-random input only needs HKDF to split it into independent keys — reaching for HKDF on a password, or PBKDF2 on an already-random secret, is a common design mistake.

```python
import hashlib
import hmac

# HKDF: HMAC-based Key Derivation Function (RFC 5869)
# Used in TLS 1.3 to derive session keys from ECDH shared secret
# stdlib implementation

def hkdf_extract(salt: bytes | None, input_key_material: bytes) -> bytes:
    """HKDF Extract step: converts input key material to a pseudorandom key."""
    if salt is None:
        salt = bytes(hashlib.sha256().digest_size)  # 32 zero bytes
    return hmac.new(salt, input_key_material, hashlib.sha256).digest()

def hkdf_expand(prk: bytes, info: bytes, length: int) -> bytes:
    """HKDF Expand step: expands a pseudorandom key to the desired length."""
    hash_len = len(prk)
    n = (length + hash_len - 1) // hash_len
    okm = b""
    t = b""
    for i in range(1, n + 1):
        t = hmac.new(prk, t + info + bytes([i]), hashlib.sha256).digest()
        okm += t
    return okm[:length]

def hkdf(input_key_material: bytes, length: int,
         salt: bytes | None = None, info: bytes = b"") -> bytes:
    """Full HKDF: extract + expand."""
    prk = hkdf_extract(salt, input_key_material)
    return hkdf_expand(prk, info, length)

# Example: derive separate encryption and MAC keys from a shared secret
shared_secret = secrets.token_bytes(32)  # e.g., output of ECDH
enc_key = hkdf(shared_secret, 32, info=b"encryption key")
mac_key = hkdf(shared_secret, 32, info=b"mac key")

print(f"Encryption key: {enc_key.hex()[:32]}...")
print(f"MAC key:        {mac_key.hex()[:32]}...")
print(f"Keys differ:    {enc_key != mac_key}")  # True — different contexts
```

### 6.5 Timing-Safe Comparison

```python
import hmac
import time

# Demonstrate why constant-time comparison matters
def insecure_compare(a: bytes, b: bytes) -> bool:
    """INSECURE: short-circuits on first mismatch — leaks timing info."""
    if len(a) != len(b):
        return False
    for x, y in zip(a, b):
        if x != y:
            return False   # returns early! timing varies with match length
    return True

def secure_compare(a: bytes, b: bytes) -> bool:
    """SECURE: constant time regardless of where strings differ."""
    return hmac.compare_digest(a, b)   # always compares all bytes

# Timing oracle demo (illustrative — real attacks need millions of samples)
target = b"secret_token_123456"
early_mismatch = b"Xecret_token_123456"   # mismatch at index 0
late_mismatch  = b"secret_token_12345X"   # mismatch at index 18

# In theory (and practice at scale):
# insecure_compare(target, early_mismatch) returns faster than
# insecure_compare(target, late_mismatch)
# Attacker uses this timing difference to guess bytes one at a time
# Against a remote API, requires millions of requests but is feasible

# hmac.compare_digest is the correct default for ALL token/secret comparisons
assert secure_compare(target, target) == True
assert secure_compare(target, early_mismatch) == False
```

---

## 7. Real-World Examples

### TLS 1.3 Session Establishment
When your browser connects to https://example.com, in order:
1. Client and server perform X25519 ECDH to establish a shared secret
2. HKDF derives a key and an IV for each direction from the shared secret. The suite names the hash, for example `TLS_AES_256_GCM_SHA384`. AES-GCM needs no separate MAC key
3. Server sends its certificate (RSA or ECDSA digital signature by a CA)
4. Client verifies the certificate chain, confirms the server's identity
5. Subsequent data encrypted with AES-256-GCM (or ChaCha20-Poly1305 on mobile)

### Certificate Lifetimes and Automated Renewal

A certificate's validity period bounds how long a stolen or mis-issued key stays useful, because
revocation checking fails open in most clients. The CA/Browser Forum's ballot SC-081 (passed April
2025) cuts the maximum publicly trusted TLS certificate lifetime from 398 days to 47 days in steps
from March 2026 to March 2029, and the reuse period for domain-validation data from 398 days to 10
days. Let's Encrypt's published schedule goes further:

| Date | Let's Encrypt profile | Certificate lifetime | Authorization reuse |
|------|----------------------|---------------------|---------------------|
| May 13, 2026 | `tlsserver` (opt-in) | 45 days | - |
| February 10, 2027 | `classic` (default) | 64 days | 10 days |
| February 16, 2028 | `classic` (default) | 45 days | 7 hours |
| Available | `shortlived` (opt-in) | 6 days | - |

At 45 days, a team that renews by hand once a quarter has expired certificates. Renewal must be an
ACME client on a timer that renews at about two-thirds of the lifetime and alerts on failure. Shorter
lifetimes also shorten the window in which a migration to a new key type, such as a post-quantum
signature, takes effect across a fleet.

### JWT (JSON Web Tokens)
A JWT = header.payload.signature
- HS256 variant: `signature = HMAC-SHA256(secret, base64(header) + "." + base64(payload))`
  — shared secret, symmetric; both issuer and verifier need the same key
- RS256 variant: `signature = RSA-SHA256-sign(private_key, header + "." + payload)`
  — asymmetric; issuer has private key, all verifiers have public key

### AWS Signature Version 4
Every AWS API request is authenticated with HMAC-SHA256. The signature incorporates the request method, URL, headers, body hash, date, and region — chaining four HMAC operations to derive a date-scoped, region-scoped signing key. A request cannot be changed in transit. It can be replayed only for a short time: in most cases AWS accepts it within five minutes of its timestamp.

### Password Storage: The LinkedIn 2012 Breach
LinkedIn stored 6.5 million passwords as unsalted SHA-1 hashes. Within three days of the database being leaked, 90% of hashes had been cracked using precomputed rainbow tables. Unsalted SHA-1 is fast enough that one RTX 4090 tests about 51 billion guesses per second (hashcat benchmark). Had LinkedIn used bcrypt at cost 10, the same GPU could attempt only about 5,700 guesses per second, and each user would have a unique salt defeating precomputation.

### Signal Protocol (Triple Ratchet)
Signal's end-to-end encryption combines PQXDH (X3DH plus the post-quantum KEM Kyber-1024) for initial key agreement with a Double Ratchet algorithm — alternating Diffie-Hellman ratchet and symmetric-key ratchet — providing forward secrecy (past messages safe if current key is compromised) and break-in recovery (messages become safe again after a compromise, once new keys are exchanged). Since October 2025 a third ratchet, SPQR, runs beside them and mixes in ML-KEM secrets, so both properties also hold against a quantum computer. The classical part is built on Curve25519 ECDH and HKDF.

### Software Release Signatures
Linux package managers (apt, yum) verify GPG signatures on every package before installation. A package maintainer signs the package hash with their RSA or Ed25519 private key; the package manager verifies with the maintainer's public key. This ensures packages have not been tampered with since signing, even if the distribution mirror is compromised.

---

## 8. Tradeoffs

### Symmetric vs Asymmetric Encryption

| Property | Symmetric (AES-256-GCM) | Asymmetric (RSA-2048) |
|----------|------------------------|----------------------|
| Speed | Very fast (~1 GB/s on modern CPU with AES-NI) | Slow (~600 KB/s for RSA decryption on one core) |
| Key size | 32 bytes (256-bit key) | 256 bytes (2048-bit key) |
| Key distribution | Hard — need secure channel to share key | Easy — publish public key freely |
| Use case | Bulk data encryption, data at rest | Key exchange, signatures, encrypting small data |
| Scalability | 1 key per pair of parties (N^2 keys for N users) | 1 key pair per user (N keys for N users) |

### Password Hashing Algorithms

| Algorithm | Speed | Salt | Built-in | GPU Resistance | Recommendation |
|-----------|-------|------|----------|---------------|---------------|
| Argon2id | Configurable | Yes (embedded) | No (third-party) | Best (memory + CPU hard) | **Default choice** — m=19456, t=2, p=1 |
| scrypt | Configurable | Yes (embedded) | No (third-party) | Good (memory-hard) | Use when Argon2id is unavailable — N=2^17, r=8, p=1 |
| bcrypt (cost 12) | ~1,400/sec (GPU) | Yes (embedded) | No (third-party) | Good | Fine for existing estates; cost >= 10, 72-byte input limit |
| PBKDF2-HMAC-SHA256 (600,000) | ~15,000/sec (GPU) | Yes (separate) | Python stdlib | Low–Medium | FIPS/stdlib-only fallback; 600,000 iterations |
| SHA-256 | ~22 billion/sec (GPU) | No | No | None | Never use for passwords alone |
| MD5 / SHA-1 | ~164 / ~51 billion/sec (GPU) | No | No | None | Never use for passwords |

```mermaid
xychart-beta
    title "GPU guesses per second, by algorithm (log10 scale)"
    x-axis ["MD5", "SHA-1", "SHA-256", "PBKDF2 (600k)", "bcrypt (cost 12)"]
    y-axis "log10(guesses per second)" 0 --> 12
    bar [11.2, 10.7, 10.3, 4.2, 3.2]
```

The table above states the numbers; the chart is what makes the gap real: one RTX 4090 tests ~22 billion SHA-256 guesses/sec, but only ~1,400 for bcrypt at cost 12, a drop of seven orders of magnitude (bars plotted as log10 of guesses/sec; hashcat 6.2.6 benchmark, scaled to the cost and the iterations in the table). PBKDF2 at 600,000 iterations is about ten times weaker than bcrypt at cost 12. The gap between SHA-256 and bcrypt is the entire reason password hashing must be intentionally slow.

### Hash Functions: Speed vs Security

| Algorithm | Throughput | Security | Notes |
|-----------|-----------|----------|-------|
| MD5 | ~10 GB/s | BROKEN | Chosen-prefix collisions in seconds; non-security checksums only |
| SHA-1 | ~5 GB/s | BROKEN | SHAttered collision 2017; chosen-prefix collision 2019; NIST disallows after 2030 |
| SHA-256 | ~1–3 GB/s (with SHA-NI) | Secure | Standard for integrity; 2^128 collision resistance |
| SHA3-256 | ~0.5–1 GB/s | Secure | Different construction (Keccak sponge); immune to length extension |
| BLAKE3 | ~5 GB/s | Secure | Very fast; parallel; good for checksums |

### HMAC vs Digital Signatures

| Property | HMAC | Digital Signature (RSA/ECDSA) |
|----------|------|-------------------------------|
| Keys | Shared secret | Public/private key pair |
| Non-repudiation | No — either party could have generated it | Yes — only private key holder can sign |
| Speed | Very fast | Slow (RSA), moderate (ECDSA) |
| Key distribution | Both parties need the secret | Public key distributable freely |
| Use case | API auth, session tokens, webhook verification | Software signing, certificates, JWTs (RS256) |

---

## 9. When to Use / When NOT to Use

### Hash Functions (SHA-256)

**Use when:**
- Verifying file or message integrity (checksums, content-addressed storage)
- As a building block for HMAC or digital signatures
- Generating deterministic identifiers from content (Git object IDs, content-addressable cache keys)
- Deduplication — same content produces same hash
- Within key derivation functions (PBKDF2, HKDF)

**Do NOT use when:**
- Storing passwords — use Argon2id, scrypt, or bcrypt instead; SHA-256 is too fast
- As a MAC — SHA-256(key || message) is vulnerable to length extension; use HMAC-SHA256
- For randomness — a hash is deterministic, not a random number generator

### Symmetric Encryption (AES-256-GCM)

**Use when:**
- Encrypting data at rest (database columns, files, disk volumes)
- Encrypting bulk data in transit (after key exchange)
- Both parties share a secret key or have established one via ECDH

**Do NOT use when:**
- You need non-repudiation — use asymmetric signatures
- The key has not been established securely — solve key distribution first
- Using ECB mode or CBC without authentication — always use GCM or another AEAD mode

### HMAC

**Use when:**
- Authenticating API requests with a shared secret
- Verifying webhook payloads
- Generating and verifying session tokens
- Any scenario where both parties share a key and need integrity + authenticity

**Do NOT use when:**
- You need non-repudiation — HMAC cannot prove who signed (either party with the key could have)
- The shared key is not truly secret
- Using it directly as a password hash — it is fast and therefore brute-forceable

### Asymmetric (RSA / ECDSA)

**Use when:**
- Key distribution is a problem (parties cannot pre-share a secret)
- Non-repudiation is required (software signing, legal documents)
- Building a PKI (certificate authorities, mTLS)

**Do NOT use when:**
- Encrypting large amounts of data — use hybrid encryption (RSA to wrap an AES key)
- RSA-1024 — NIST disallowed it in 2014; RSA-2048 is the floor, RSA-3072 for a full 128-bit security level
- Raw RSA without proper padding (OAEP for encryption, PSS for signing)
- The confidentiality horizon runs past the 2030s — pair it with a hybrid post-quantum key exchange (§4.8)

### Argon2id / scrypt / bcrypt / PBKDF2

**Always use one of these when:**
- Storing user passwords
- Deriving encryption keys from user-chosen passwords

**Never use:**
- Plain SHA-256/SHA-512 for password storage, regardless of salting
- MD5 or SHA-1 in any new security context
- Reversible encryption of any kind for passwords — 3DES has been disallowed by NIST for encryption since the end of 2023, but the deeper error is that a password you can decrypt is a password the attacker can decrypt

---

## 10. Common Pitfalls

### Pitfall 1: Plain SHA-256 for Password Storage

```python
# BROKEN: Fast hash makes brute-force trivial
import hashlib

def store_password_broken(password: str) -> str:
    # SHA-256 alone: a GPU runs billions of hashes/sec
    # No salt: rainbow table attack works across all users at once
    return hashlib.sha256(password.encode()).hexdigest()

# Attacker with one RTX 4090:
# 22 billion SHA-256/sec
# "password123" cracked in milliseconds from a dictionary
# All users with the same password get the same hash — crack once, break many
```

```python
# FIX: Use PBKDF2-HMAC-SHA256 with 600,000 iterations + unique random salt
import hashlib
import secrets
import hmac
import base64

ITERATIONS = 600_000
SALT_BYTES  = 32

def store_password_correct(password: str) -> str:
    """Returns a single string containing algorithm, iterations, salt, and hash."""
    salt = secrets.token_bytes(SALT_BYTES)   # unique per user
    dk = hashlib.pbkdf2_hmac(
        hash_name="sha256",
        password=password.encode("utf-8"),
        salt=salt,
        iterations=ITERATIONS,
    )
    # Encode all components into one storable string
    salt_b64 = base64.b64encode(salt).decode()
    hash_b64  = base64.b64encode(dk).decode()
    return f"pbkdf2_sha256${ITERATIONS}${salt_b64}${hash_b64}"

def verify_password_correct(password: str, stored: str) -> bool:
    parts = stored.split("$")
    algorithm, iterations, salt_b64, hash_b64 = parts
    salt     = base64.b64decode(salt_b64)
    expected = base64.b64decode(hash_b64)
    iterations = int(iterations)
    dk = hashlib.pbkdf2_hmac(
        hash_name="sha256",
        password=password.encode("utf-8"),
        salt=salt,
        iterations=iterations,
    )
    return hmac.compare_digest(dk, expected)
    # GPU runs ~15,000 PBKDF2-SHA256-600k hashes/sec, 1.5 million times slower
```

### Pitfall 2: Non-Constant-Time Comparison for Secrets

```python
# BROKEN: Python's == operator short-circuits — returns False on first mismatch
# An attacker querying your API millions of times can statistically measure
# how long comparisons take and deduce the correct token byte by byte.

import os

VALID_API_KEY = "supersecrettoken123"

def check_api_key_broken(provided_key: str) -> bool:
    return provided_key == VALID_API_KEY   # TIMING VULNERABLE
    # When provided_key = "X...", comparison exits in ~50 ns
    # When provided_key = "su...", comparison exits in ~100 ns (more bytes match)
    # Statistical difference is measurable from network even with noise
```

<!-- clip early-no-gives-the-letter-away -->

```python
# FIX: Always use hmac.compare_digest for comparing secrets and tokens
import hmac

VALID_API_KEY = b"supersecrettoken123"

def check_api_key_correct(provided_key: str) -> bool:
    provided_bytes = provided_key.encode("utf-8")
    # compare_digest examines ALL bytes regardless of where mismatch occurs
    # Takes the same time whether 0 bytes match or all but 1 match
    return hmac.compare_digest(provided_bytes, VALID_API_KEY)
```

### Pitfall 3: Reusing AES-GCM Nonce

```python
# BROKEN: Reusing the same nonce with the same AES-GCM key is catastrophic.
# Given two ciphertexts encrypted with the same key and nonce:
# C1 = P1 XOR keystream, C2 = P2 XOR keystream
# C1 XOR C2 = P1 XOR P2  => attacker can recover plaintext relationships
# IVs matter in CBC too: the BEAST attack (2011) used the predictable IV of TLS 1.0.

import os

key = os.urandom(32)
FIXED_NONCE = bytes(12)   # DO NOT DO THIS in real code

# Both messages encrypted with the same keystream — trivially breakable
```

<!-- clip same-noise-twice-gives-it-away -->

```python
# FIX: Generate a fresh random nonce for every encryption operation.
# Store nonce alongside ciphertext (it is not secret).
import os
import struct

def encrypt_message(key: bytes, plaintext: bytes) -> bytes:
    """Returns nonce + ciphertext (12 bytes nonce prefix)."""
    # Generate a unique nonce for this operation
    nonce = os.urandom(12)   # 96-bit random nonce
    # With secrets.token_bytes(12) or os.urandom(12), nonce collision
    # probability after 2^32 messages is ~1 in 2^32 — negligible.
    # For high-volume systems (>1 billion messages/key), rotate the key.
    
    # NOTE: AES-GCM requires the `cryptography` library for actual encryption;
    # this shows the nonce management pattern using stdlib's os.urandom.
    # The nonce is prepended to ciphertext so the recipient can extract it.
    
    # Pseudocode for actual AES-GCM (requires `cryptography` package):
    # from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    # ciphertext_and_tag = AESGCM(key).encrypt(nonce, plaintext, None)
    # return nonce + ciphertext_and_tag
    
    return nonce  # placeholder for illustration

def decrypt_message(key: bytes, nonce_and_ciphertext: bytes) -> bytes:
    nonce      = nonce_and_ciphertext[:12]
    ciphertext = nonce_and_ciphertext[12:]
    # AESGCM(key).decrypt(nonce, ciphertext, None) — raises exception if tag invalid
    pass
```

### Pitfall 4: Length Extension Attacks on H(key || message)

```python
# BROKEN: Naive MAC using SHA-256(key + message) is vulnerable to length extension.
# SHA-256 internal state after processing message m is exactly H(key || m).
# An attacker who knows H(key || m) can compute H(key || m || padding || extra)
# without knowing the key, forging valid MACs for extended messages.

import hashlib

SECRET_KEY = b"mysecretkey"

def naive_mac_broken(message: bytes) -> str:
    return hashlib.sha256(SECRET_KEY + message).hexdigest()
    # An attacker seeing this MAC can extend the message and forge a valid MAC.
```

<!-- clip go-on-where-the-hash-stopped -->

```python
# FIX: Use HMAC-SHA256, which wraps the hash in a two-pass construction
# that prevents length extension by design.

import hmac
import hashlib
import secrets

SECRET_KEY = secrets.token_bytes(32)

def correct_mac(message: bytes) -> bytes:
    return hmac.new(SECRET_KEY, message, hashlib.sha256).digest()
    # The double-hash structure of HMAC makes length extension impossible.
```

---

## 11. Technologies & Tools

| Tool / Library | Language | Purpose | Notes |
|---------------|----------|---------|-------|
| Python `hashlib` | Python | SHA-*, BLAKE2, PBKDF2-HMAC | Standard library; no install needed |
| Python `hmac` | Python | HMAC-SHA256, constant-time compare | Standard library |
| Python `secrets` | Python | Cryptographically secure random bytes/tokens | Standard library; use instead of `random` |
| `cryptography` (PyPI) | Python | AES-GCM, RSA, ECDSA, X25519 | De-facto Python crypto library; wraps OpenSSL |
| `argon2-cffi` (PyPI) | Python | Argon2id password hashing | The default choice for new systems (OWASP) |
| `bcrypt` (PyPI) | Python | bcrypt password hashing | Well-studied; fine for existing estates |
| OpenSSL | C / CLI | TLS, AES, RSA, ECC, X.509 | Foundation for most TLS implementations |
| Bouncy Castle | Java | Full crypto suite | Common in Java/Android |
| libsodium / NaCl | C | Modern crypto primitives (Curve25519, XSalsa20, Poly1305) | High-level, hard-to-misuse API |
| AWS KMS | Cloud | Key management, envelope encryption | Managed HSM; never see raw keys |
| HashiCorp Vault | Infrastructure | Secrets management, key rotation, PKI | See `../../devops/secrets_management/` |
| Let's Encrypt | Infrastructure | Free TLS certificates (ACME protocol) | `classic` profile default; `tlsserver` profile issues 45-day and `shortlived` 6-day certificates, so renewal must be automated |
| GnuPG (GPG) | CLI | File encryption, signing, key management | Common for package signing |
| Java `javax.crypto` | Java | AES, RSA, HMAC, KeyDerivation | Standard Java crypto API |

---

## 12. Interview Questions with Answers

**Q: Why should you never use SHA-256 directly to store passwords?**
**Short:** SHA-256 is designed to be fast, so one GPU can try about 22 billion guesses per second, while a memory-hard, salted algorithm like Argon2id is intentionally slow to resist that.
SHA-256 is designed to be fast — one RTX 4090 computes about 22 billion SHA-256 hashes per second. An attacker who steals your password database can attempt billions of guesses per second. Password hashing requires intentional slowness and memory-hardness (Argon2id at m=19456, t=2, p=1 makes every guess allocate 19 MiB; bcrypt at cost 12 takes ~200 ms) plus a unique salt per user (defeating rainbow table precomputation). Use Argon2id, or scrypt/bcrypt where it is unavailable — never plain hash functions — for passwords.

**Q: What is a timing attack and why does it affect MAC verification?**
**Short:** A timing attack measures response-time differences from a short-circuiting `==` to learn matching bytes one at a time; `hmac.compare_digest` prevents it with constant-time comparison.
A timing attack exploits the fact that Python's `==` operator short-circuits — it returns False as soon as it finds the first mismatched byte. An attacker who can make millions of API calls can statistically measure response times to determine how many bytes of their guessed token match the real token, byte by byte. `hmac.compare_digest` is specifically designed to compare all bytes in constant time regardless of where (or whether) a mismatch occurs, eliminating this information leak.

**Q: Why is HMAC preferred over H(key || message) for MACs?**
**Short:** SHA-2's length-extension vulnerability lets an attacker forge a valid MAC for extended messages under `H(key||message)`, which HMAC's nested construction prevents.
SHA-2 functions are susceptible to length extension attacks: given H(m), an attacker can compute H(m || padding || extra) without knowing m. If the MAC is H(key || message), the attacker can compute a valid MAC for (message || padding || extra) without knowing the key. HMAC's nested construction — H(K XOR opad || H(K XOR ipad || message)) — prevents length extension because the outer hash wraps the inner hash output rather than the message. SHA-3 (Keccak sponge) is inherently immune to length extension, making H(key || message) with SHA-3 technically safe, but HMAC with SHA-2 is the universally deployed standard.

**Q: What is the difference between encryption and hashing?**
**Short:** Hashing is one-way and irreversible, used for integrity and password storage, while encryption is two-way and reversible with a key, used for confidentiality.
Hashing is one-way and deterministic: given H(m), you cannot recover m (only verify against it). Encryption is two-way: given ciphertext and key, you can recover the original plaintext. Hashing is used for integrity verification and password storage; encryption is used for confidentiality (protecting data you need to read later). A common mistake is "encrypting" passwords — if you can decrypt them, so can an attacker who compromises your key.

**Q: What is a nonce and why must AES-GCM nonces be unique?**
**Short:** Reusing a nonce with the same key makes two ciphertexts share a keystream, so XORing them cancels it out and leaks the XOR of the two plaintexts.
A nonce (number used once) is the initialization vector for AES-GCM. AES-GCM generates a keystream: a sequence of pseudorandom bytes derived from key + nonce, then XORs this keystream with the plaintext. If two different plaintexts are encrypted with the same key and same nonce, both ciphertexts are XORed with the same keystream. XORing the two ciphertexts cancels the keystream (C1 XOR C2 = P1 XOR P2), giving the attacker direct XOR of the plaintexts — sufficient to reconstruct both. Additionally, the authentication tag mechanism is completely broken. Always generate a random 12-byte nonce per message with `os.urandom(12)`.

**Q: What is the Diffie-Hellman key exchange and what problem does it solve?**
**Short:** DH lets two parties derive a shared secret over an untrusted channel without ever transmitting it, relying on the hardness of the discrete logarithm problem.
DH solves the key distribution problem: how to establish a shared symmetric secret between two parties communicating over an untrusted channel, without ever transmitting that secret. Both parties exchange public values (g^a mod p and g^b mod p), each apply their private value to the other's public value, and arrive at the same shared secret g^ab mod p. An eavesdropper who sees both public values cannot compute g^ab without solving the discrete logarithm problem. ECDH does the same over elliptic curves with smaller keys (256-bit vs 2048-bit) and faster computation (about 7x for X25519 against 2048-bit DH).

**Q: What is the difference between HMAC and digital signatures?**
**Short:** HMAC uses a shared secret so either party could have produced it, giving no non-repudiation, while a signature's private key proves authorship even to third parties.
HMAC uses a shared secret key — both parties can generate and verify the MAC, so you cannot prove to a third party which party generated it (no non-repudiation). Digital signatures use a public/private key pair — only the private key holder can generate the signature, but anyone with the public key can verify it. If Alice signs a message with her private key, she cannot later deny signing it (non-repudiation). HMAC is faster and simpler; digital signatures are needed when you need to prove authorship to parties who don't share your secret.

**Q: What is a salt, and how does it prevent rainbow table attacks?**
**Short:** A unique per-user salt combined with the password forces an attacker to compute a fresh hash per user, making a precomputed rainbow table useless.
A salt is a random value (typically 16–32 bytes) generated uniquely per user and prepended (or combined) with the password before hashing. Without salting, an attacker can precompute a rainbow table: a large precomputed database mapping hashes back to passwords (billions of entries, gigabytes in size). Any user whose password is in the table is cracked instantly. With salting, the attacker must compute H(unique_salt + password) separately for each user — precomputation becomes impossible because each salt makes the hash space unique. Modern algorithms (bcrypt, Argon2) embed the salt automatically in the output string.

**Q: What does AES-GCM's authentication tag protect against?**
**Short:** The 16-byte tag detects any tampering with the ciphertext or associated data, causing decryption to fail rather than silently returning modified plaintext.
The 16-byte authentication tag is an AEAD (Authenticated Encryption with Associated Data) component — it is a keyed checksum (GHASH, masked with the AES encryption of the nonce block) over the ciphertext and any additional associated data (e.g., headers, metadata). Unlike HMAC, GHASH breaks when a nonce is used twice: the attacker can recover its key and forge tags. If the ciphertext is tampered with in transit (bit flipping, truncation, reordering), the tag verification fails and decryption raises an exception before any plaintext is returned. Without authentication (e.g., AES-CBC without a separate MAC), bit-flipping attacks on CBC allow an attacker to make predictable modifications to the decrypted plaintext. Always use an AEAD mode; never use AES-ECB or AES-CBC without a MAC.

**Q: Why is RSA used to exchange keys but not to encrypt bulk data?**
**Short:** RSA is slow with the private key (~0.3 ms for 190 bytes) and size-limited, so hybrid encryption uses RSA only to wrap an AES key, then AES-GCM to encrypt the actual data.
RSA encryption / decryption is computationally expensive — roughly 0.3 ms per RSA-2048 decryption, so about 600 KB/s, compared to ~1 GB/s for AES-256-GCM. RSA also has a maximum message size (limited to key size minus padding overhead — about 190 bytes for RSA-2048 with OAEP). The standard pattern is hybrid encryption: use RSA to encrypt a randomly generated 32-byte AES key, then use AES-GCM to encrypt the actual data. This gives the key distribution advantages of asymmetric crypto with the speed of symmetric crypto.

**Q: What is forward secrecy and how does ECDH provide it?**
**Short:** Forward secrecy means a stolen long-term key can't decrypt past sessions, which ephemeral ECDH provides by discarding each session's private key after use.
Forward secrecy (perfect forward secrecy) means that compromise of a long-term private key does not compromise past session recordings. TLS 1.3 achieves this by using ephemeral ECDH: each TLS session generates a new temporary key pair, derives a session key, then discards the private key. Even if an attacker records all traffic and later steals the server's certificate private key, they cannot decrypt past sessions because each session used a unique ephemeral ECDH private key that no longer exists. TLS 1.2 with RSA key exchange (sending the AES key encrypted with the server's long-term RSA key) does not have forward secrecy.

**Q: What is the birthday paradox and how does it apply to hash collision resistance?**
**Short:** Collisions in an n-bit hash need only about 2^(n/2) random inputs to find with 50% probability, which is why 128-bit MD5 collisions are feasible but 256-bit SHA-256 ones are not.
The birthday paradox states that in a room of 23 people, there is >50% probability two share a birthday. Analogously, for a hash function with n-bit output, you need approximately 2^(n/2) random inputs to find a collision with 50% probability — not 2^n as intuition suggests. SHA-256 has 256-bit output, so collision resistance requires finding 2^128 hashes — computationally infeasible. MD5 (128-bit output) requires only 2^64 hashes to find a collision — feasible with modern hardware, and actual collision-generating tools exist.

**Q: What is the difference between entropy and randomness in cryptography?**
**Short:** Security-critical randomness needs a hardware-entropy-backed CSPRNG like `secrets`, not a predictable PRNG like Python's Mersenne-Twister-based `random` module.
Cryptographic security requires high-entropy randomness — unpredictability backed by physical randomness sources. Python's `random` module is a pseudo-random number generator (Mersenne Twister) — its state can be predicted from 624 outputs, making it completely inappropriate for security. `secrets.token_bytes(n)` uses the OS CSPRNG (on Linux: `getrandom()` or `/dev/urandom`; on macOS: `arc4random`) which gathers entropy from hardware events (interrupt timing, disk activity, thermal noise). Always use `secrets` for generating keys, salts, tokens, and any security-critical random values.

**Q: Explain how bcrypt's cost factor provides tunable slowness.**
**Short:** Each increment of bcrypt's cost factor doubles the 2^cost rounds of key setup, letting operators raise verification time as hardware gets faster; its input limit is 72 bytes.
bcrypt is the Blowfish cipher initialization function (expensive_key_setup) applied to a password. The cost factor determines the number of iterations: the function performs 2^cost rounds of the expensive key setup, so each increment doubles the work. OWASP's floor is cost 10 (~100 ms on a modern server); cost 12 is ~300–400 ms. As hardware gets faster, you increase the cost factor to maintain the desired verification time. GPUs are relatively ineffective against bcrypt because it requires large amounts of sequential memory access that GPUs cannot parallelize efficiently, unlike SHA-256. One sharp edge: bcrypt reads at most 72 bytes. Older libraries drop the rest without a word, and the Python `bcrypt` package raises `ValueError`. For longer passphrases, take HMAC-SHA384 with a secret pepper first and encode it as base64 (64 characters), because bcrypt stops at a zero byte and a raw digest can hold one. Without the pepper, a leaked SHA hash of the same password can be tested against the bcrypt hash.

**Q: What is a key derivation function (KDF) and when would you use PBKDF2 vs HKDF?**
**Short:** PBKDF2 adds computational hardness to stretch a low-entropy password, while HKDF cheaply derives multiple keys from an already high-entropy secret like an ECDH output.
A KDF derives one or more cryptographic keys from a source of keying material. PBKDF2 is a password-based KDF: it adds computational hardness (via iteration count) to derive a key from a low-entropy, human-chosen password — its purpose is to make brute-force expensive. HKDF (HMAC-based KDF) is for high-entropy inputs: it derives multiple cryptographically independent keys from an already-secret, high-entropy input like an ECDH shared secret. HKDF adds no computational overhead (it is fast), relying instead on the input's existing entropy. Use PBKDF2 (or bcrypt/Argon2) for passwords; use HKDF for deriving session keys from a key exchange output.

**Q: What is authenticated encryption with associated data (AEAD) and what goes in the "associated data"?**
**Short:** AEAD encrypts plaintext for confidentiality while also authenticating unencrypted metadata like headers, so tampering with either breaks the authentication tag.
AEAD encrypts plaintext (for confidentiality) and also authenticates associated data that is not encrypted (for integrity). Associated data is typically metadata that must be sent in plaintext but must not be tampered with — for example, a packet header, a recipient identifier, or a version number. An attacker cannot modify the associated data without breaking the authentication tag, even though the associated data is not encrypted. In AES-GCM, passing associated data as the `aad` parameter ensures that both the ciphertext and the metadata are covered by the authentication tag.

**Q: Which of today's primitives survive a quantum computer, and what replaces the ones that don't?**
**Short:** Symmetric crypto like AES-256 survives with its margin halved by Grover's algorithm, but Shor's algorithm breaks RSA/ECDH/ECDSA outright, replaced by NIST's ML-KEM and ML-DSA.
Symmetric primitives survive with a doubled key size; every deployed asymmetric primitive does not. Grover's algorithm only square-roots a brute-force search, so AES-256 retains a 128-bit margin and SHA-384/512 retain theirs — that is why AES-256 is preferred over AES-128 for long-lived data. Shor's algorithm, by contrast, breaks RSA, ECDH, ECDSA and Ed25519 outright. NIST published the replacements in August 2024: FIPS 203 ML-KEM (key encapsulation), FIPS 204 ML-DSA and FIPS 205 SLH-DSA (signatures), and added a fifth algorithm on 11 March 2025 — HQC, a code-based KEM chosen as a non-lattice backup for ML-KEM, with a draft standard due around 2026 and a final one in 2027. Deployment is hybrid rather than a swap — TLS 1.3's `X25519MLKEM768` group feeds both an X25519 and an ML-KEM-768 shared secret into the KDF, so the session holds if either survives. RFC 10024 (August 2026) standardizes the group, and Chrome, Firefox, OpenSSL 3.5+, Go 1.24+ and JDK 27 offer it by default.

**Q: Why is "harvest now, decrypt later" a present-tense risk rather than a future one?**
**Short:** An adversary can record encrypted traffic today and decrypt it once a quantum computer exists, so the exposure date is the recording date, not the decryption date.
Because an adversary can record encrypted traffic today and decrypt it once a quantum computer exists, the exposure date is the recording date, not the decryption date. Any data whose confidentiality must outlast the 2030s — health records, state secrets, long-term contracts — is already at risk if it crosses the wire under a classical-only key exchange. This is why hybrid post-quantum key exchange shipped in browsers years ahead of post-quantum certificates: key exchange protects data retroactively, whereas a forged signature can only be used against a future connection, so signature migration can wait for the ecosystem.

**Q: What does the hybrid post-quantum TLS 1.3 group cost on the wire, and do you have to turn it on?**
**Short:** RFC 10024's X25519MLKEM768 grows the client key share from 32 to 1,216 bytes and the server share to 1,120 bytes; OpenSSL 3.5+, Go 1.24+ and JDK 27 offer it unprompted.
The cost is handshake bytes, not CPU. RFC 10024 (August 2026) defines `X25519MLKEM768` as an X25519 share concatenated with an ML-KEM-768 share: the client sends 1,216 bytes (1,184 B encapsulation key plus 32 B X25519) and the server replies with 1,120 bytes (1,088 B ciphertext plus 32 B X25519), against 32 bytes each way for plain X25519. In most stacks it is already on: OpenSSL 3.5+ sends `X25519MLKEM768` and `X25519` key shares by default, Go 1.24+ enables it when `Config.CurvePreferences` is nil, and JDK 27 (JEP 527) puts it first in the JSSE named-group list. The way to lose it is to pin the group list yourself, for example with `jdk.tls.namedGroups` or an explicit `CurvePreferences`, which silently drops the hybrid group. The other two RFC 10024 groups, `SecP256r1MLKEM768` and `SecP384r1MLKEM1024`, use NIST P-256 and P-384 for deployments that need both shared secrets from FIPS-approved mechanisms, and JDK 27 leaves them off by default.

**Q: Why does NIST standardize FN-DSA (Falcon) when it already has ML-DSA, and what is the catch?**
**Short:** FN-DSA-512 signatures are 666 B against ML-DSA-44's 2,420 B, which matters in certificate chains, but its floating-point signer is hard to make constant-time.
Both are lattice signatures, but they optimize different things. ML-DSA (FIPS 204) uses only integer arithmetic and is straightforward to implement safely, at 1,312-byte public keys and 2,420-byte signatures. FN-DSA, the Falcon-based scheme NIST is standardizing as FIPS 206, uses NTRU lattices and a fast-Fourier Gaussian sampler to reach 897-byte keys and 666-byte signatures. A TLS chain carries several signatures and keys per handshake, so the difference is kilobytes per connection. The catch is the signer: its double-precision floating-point sampler is difficult to run in constant time and bit-identically across CPUs, so a weak implementation leaks the key through timing. Use ML-DSA by default; consider FN-DSA where size dominates and signing happens in a controlled environment, such as a CA or a firmware build server.

**Q: By when do RSA and ECC keys have to be gone under NIST's post-quantum transition plan?**
**Short:** NIST IR 8547 (draft) deprecates 112-bit RSA and ECC after 2030 and disallows all quantum-vulnerable RSA, ECDSA, EdDSA and (EC)DH after 2035.
The initial public draft of NIST IR 8547 (November 12, 2024) puts 112-bit-strength public-key schemes, such as RSA-2048 and 224-bit curves, at "deprecated after 2030, disallowed after 2035", and every quantum-vulnerable scheme at 128-bit strength or more, including P-256, RSA-3072 and Ed25519, at "disallowed after 2035". This applies to both signatures and key establishment. It replaces the older SP 800-57 plan to disallow 112-bit schemes in 2031, so that systems migrate once, directly to ML-KEM and ML-DSA, instead of first moving to larger classical keys. For planning, treat 2030 as the end of RSA-2048 and 2035 as the end of classical public-key cryptography, and start with long-lived keys in firmware and root certificates.

**Q: Why are TLS certificate lifetimes being cut to 45-47 days, and what has to change operationally?**
**Short:** Shorter lifetimes bound how long a stolen or mis-issued certificate stays usable because revocation checks fail open; renewal must become a fully automated ACME job with alerting.
Revocation is unreliable in practice: most clients skip or soft-fail OCSP and CRL checks, so a compromised key stays usable until the certificate expires. CA/Browser Forum ballot SC-081 (passed April 2025) therefore reduces the maximum lifetime from 398 days to 47 days by March 2029, and domain-validation reuse to 10 days. Let's Encrypt offers 45-day certificates in its opt-in `tlsserver` profile since May 13, 2026, with its default `classic` profile scheduled for 64 days in February 2027 and 45 days in February 2028, and a 6-day `shortlived` profile. At those lifetimes, manual renewal causes outages: run an ACME client that renews at about two-thirds of the lifetime, monitor expiry from outside, and remove certificate pinning, which turns every renewal into a client release.

---

## 13. Best Practices

### Key Management
- Never hardcode keys in source code — use environment variables, AWS KMS, HashiCorp Vault, or GCP Secret Manager (see `../../devops/secrets_management/`)
- Rotate encryption keys regularly; maintain key versioning so old data can be decrypted and re-encrypted
- Use envelope encryption for data at rest: a data encryption key (DEK) encrypts the data; a key encryption key (KEK) encrypts the DEK; KEK lives in a hardware security module (HSM) or KMS
- Generate keys with `secrets.token_bytes(32)` — never with Python's `random` module

### Hashing
- Use SHA-256 or SHA-3-256 for integrity verification, HMAC, digital signatures
- Never use MD5 or SHA-1 in new security code
- For file checksums where collision resistance is not security-critical (content-addressable storage), SHA-256 or BLAKE3 are appropriate
- Always hash passwords with Argon2id (m=19456, t=2, p=1), scrypt, or bcrypt (cost >= 10) — never with plain SHA-256

### Encryption
- Default to AES-256-GCM for symmetric encryption; it is authenticated by default
- Generate a fresh random 96-bit (12-byte) nonce per encryption operation; store alongside ciphertext
- Use hybrid encryption for asymmetric scenarios: RSA or ECDH to wrap an AES key, AES-GCM for data
- Prefer X25519/Ed25519 over RSA for new systems; they are faster, have smaller keys, and are harder to mis-implement
- Enable a hybrid post-quantum TLS group (`X25519MLKEM768`) wherever your TLS stack supports it, and default to AES-256 over AES-128 for anything with a long confidentiality horizon

### HMAC and Token Verification
- Always use `hmac.compare_digest` for comparing MACs, tokens, and any secret values
- Use HMAC-SHA256 instead of plain SHA-256 for MACs — prevents length extension attacks
- HMAC key should be at least 32 bytes (256-bit), generated with `secrets.token_bytes(32)`
- Include context in HMAC inputs to prevent cross-protocol attacks: `HMAC(key, "reset_token:" + user_id + ":" + timestamp)`

### Password Storage
- Hash with Argon2id (m=19456, t=2, p=1), scrypt, or bcrypt (cost >= 10) — each includes automatic salting
- If restricted to stdlib or a FIPS boundary: use PBKDF2-HMAC-SHA256 with 600,000 iterations and a 32-byte random salt
- Tune Argon2id memory (or bcrypt cost) so verification takes 100–300 ms on your hardware; re-evaluate every 18 months
- If passwords can exceed 72 bytes, use HMAC-SHA384 with a secret pepper and base64 before bcrypt: it reads at most 72 bytes and stops at a zero byte
- Never store passwords in retrievable form — not encrypted, not plain SHA-256

### Randomness
- `secrets.token_bytes(n)` — cryptographically secure random bytes
- `secrets.token_hex(n)` — hex string of n random bytes
- `secrets.token_urlsafe(n)` — URL-safe base64 of n random bytes
- `os.urandom(n)` — lower-level equivalent; same security as `secrets`
- Never use `random.random()`, `random.randint()`, or `uuid.uuid4()` (which uses `os.urandom` internally but is not guaranteed) for security purposes

### General
- Keep cryptographic code isolated in a single module; make it easy to audit and swap implementations
- Prefer well-audited libraries (`cryptography`, `bcrypt`, `argon2-cffi`) over custom implementations
- Fail closed: if tag verification fails, raise an exception — never attempt to use unauthenticated data
- Log authentication failures with sufficient context to detect brute-force attempts; never log plaintext passwords or keys

---

## 14. Case Study

### Password Storage System: The Wrong Way, the Better Way, and the Right Way

**Scenario**: You are a backend engineer at a startup. The system stores 500,000 user accounts. You are auditing the password storage after a security review identifies it as a critical risk. Here are three generations of the implementation:

---

#### Generation 1: BROKEN — Plain Text Storage

```python
# GENERATION 1: BROKEN — Never store plaintext passwords
import sqlite3

class UserStorageGen1:
    def __init__(self, db_path=":memory:"):
        self.conn = sqlite3.connect(db_path)
        self.conn.execute(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT)"
        )

    def create_user(self, username: str, password: str) -> int:
        # BROKEN: Stores password in plain text
        # When DB is dumped (SQL injection, backup exposure, insider threat),
        # attacker immediately has all 500,000 passwords.
        # Password reuse means attacker now owns accounts at other services too.
        cur = self.conn.execute(
            "INSERT INTO users (username, password) VALUES (?, ?)",
            (username, password)
        )
        return cur.lastrowid

    def authenticate_gen1(self, username: str, password: str) -> bool:
        row = self.conn.execute(
            "SELECT password FROM users WHERE username = ?", (username,)
        ).fetchone()
        if not row:
            return False
        return row[0] == password   # Direct comparison: fast but catastrophic on breach
```

#### Generation 2: BROKEN — Unsalted SHA-256

```python
import hashlib

class UserStorageGen2:
    def create_user(self, username: str, password: str) -> str:
        # BROKEN 1: No salt — all users with "password123" store the same hash.
        #   Attacker cracks once, breaks all.
        # BROKEN 2: SHA-256 is ~22 billion hashes/sec on one GPU.
        #   Attacker tries the top 10,000 passwords in under a microsecond.
        # BROKEN 3: Rainbow tables precomputed for top-billion passwords exist online.
        return hashlib.sha256(password.encode()).hexdigest()

    def authenticate_gen2(self, stored_hash: str, password: str) -> bool:
        candidate = hashlib.sha256(password.encode()).hexdigest()
        return stored_hash == candidate  # Also timing-vulnerable
```

#### Generation 3: FIX — PBKDF2-HMAC-SHA256 with Random Salt

```python
import hashlib
import hmac
import secrets
import base64
import time
import sqlite3
from typing import Optional

# OWASP Password Storage Cheat Sheet: 600,000 iterations for PBKDF2-HMAC-SHA256
PBKDF2_ITERATIONS = 600_000
SALT_LENGTH       = 32      # 256-bit salt
DK_LENGTH         = 32      # 256-bit derived key

class PasswordHasher:
    """
    Handles password hashing using PBKDF2-HMAC-SHA256.
    This is the stdlib equivalent of bcrypt when bcrypt is unavailable.
    In production, prefer Argon2id (m=19456, t=2, p=1) over PBKDF2 —
    PBKDF2 is not memory-hard, so it gives a GPU attacker the best odds
    of the four approved options.
    """

    @staticmethod
    def hash(password: str) -> str:
        """Hash a password. Returns a single storable string."""
        if not password:
            raise ValueError("Password must not be empty")
        
        salt = secrets.token_bytes(SALT_LENGTH)
        dk = hashlib.pbkdf2_hmac(
            hash_name="sha256",
            password=password.encode("utf-8"),
            salt=salt,
            iterations=PBKDF2_ITERATIONS,
            dklen=DK_LENGTH,
        )
        # Format: algorithm$iterations$salt_b64$hash_b64
        return "$".join([
            "pbkdf2_sha256",
            str(PBKDF2_ITERATIONS),
            base64.b64encode(salt).decode("ascii"),
            base64.b64encode(dk).decode("ascii"),
        ])

    @staticmethod
    def verify(password: str, stored: str) -> bool:
        """Verify a password against a stored hash. Always constant-time."""
        try:
            algorithm, iterations_str, salt_b64, hash_b64 = stored.split("$")
        except ValueError:
            return False   # Malformed record — fail closed

        if algorithm != "pbkdf2_sha256":
            return False

        salt     = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        iterations = int(iterations_str)

        dk = hashlib.pbkdf2_hmac(
            hash_name="sha256",
            password=password.encode("utf-8"),
            salt=salt,
            iterations=iterations,
            dklen=len(expected),
        )
        # CRITICAL: constant-time comparison prevents timing oracle attacks
        return hmac.compare_digest(dk, expected)

    @staticmethod
    def needs_rehash(stored: str, current_iterations: int = PBKDF2_ITERATIONS) -> bool:
        """Check if a stored hash should be upgraded (e.g., iteration count increased)."""
        try:
            _, iterations_str, _, _ = stored.split("$")
            return int(iterations_str) < current_iterations
        except ValueError:
            return True


class SecureUserStore:
    def __init__(self, db_path: str = ":memory:"):
        self.conn = sqlite3.connect(db_path)
        self.conn.execute("""
            CREATE TABLE users (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                username     TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at   REAL NOT NULL
            )
        """)
        self.hasher = PasswordHasher()
        self.dummy_hash = self.hasher.hash(secrets.token_urlsafe(32))

    def create_user(self, username: str, password: str) -> int:
        """Create a new user with a securely hashed password."""
        password_hash = self.hasher.hash(password)
        try:
            cur = self.conn.execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                (username, password_hash, time.time())
            )
            return cur.lastrowid
        except sqlite3.IntegrityError:
            raise ValueError(f"Username '{username}' already exists")

    def authenticate(self, username: str, password: str) -> Optional[int]:
        """
        Authenticate a user. Returns user ID on success, None on failure.
        Timing: one PBKDF2 run whether or not the user exists,
        to prevent username enumeration via timing.
        """
        row = self.conn.execute(
            "SELECT id, password_hash FROM users WHERE username = ?", (username,)
        ).fetchone()

        if row is None:
            # One verify against a ready hash. Hashing here too would double the
            # time and give the unknown username away.
            self.hasher.verify(password, self.dummy_hash)
            return None

        user_id, stored_hash = row
        if not self.hasher.verify(password, stored_hash):
            return None

        # Upgrade hash if iteration count has increased since this user last logged in
        if self.hasher.needs_rehash(stored_hash):
            new_hash = self.hasher.hash(password)
            self.conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (new_hash, user_id)
            )
            self.conn.commit()

        return user_id


def benchmark_password_hashing():
    """Demonstrate that intentional slowness is the key defense."""
    hasher = PasswordHasher()
    password = "mysecretpassword"

    # Measure PBKDF2 hash time
    start = time.perf_counter()
    stored = hasher.hash(password)
    hash_time_ms = (time.perf_counter() - start) * 1000

    # Measure verification time
    start = time.perf_counter()
    valid = hasher.verify(password, stored)
    verify_time_ms = (time.perf_counter() - start) * 1000

    # Measure plain SHA-256 for comparison
    start = time.perf_counter()
    for _ in range(1000):
        hashlib.sha256(password.encode()).hexdigest()
    sha256_time_us = (time.perf_counter() - start) * 1000 / 1000  # us per hash

    print("Password hashing benchmarks")
    print("=" * 50)
    print(f"PBKDF2-HMAC-SHA256 ({PBKDF2_ITERATIONS:,} iterations):")
    print(f"  Hash time:    {hash_time_ms:.1f} ms")
    print(f"  Verify time:  {verify_time_ms:.1f} ms")
    print(f"  Valid:        {valid}")
    print()
    print(f"Plain SHA-256:")
    print(f"  Hash time:    {sha256_time_us:.3f} ms (per hash)")
    print()
    if hash_time_ms > 0:
        speedup = hash_time_ms / sha256_time_us
        print(f"PBKDF2 is {speedup:.0f}x slower than SHA-256 per hash")
        sha256_per_sec = 1000 / sha256_time_us
        pbkdf2_per_sec = 1000 / hash_time_ms
        print(f"SHA-256 throughput:   {sha256_per_sec:,.0f} hashes/sec")
        print(f"PBKDF2 throughput:    {pbkdf2_per_sec:,.1f} hashes/sec")
        print()
        print("Attacker with 1 GPU cracking a leaked database:")
        gpu_sha256_per_sec = 22_000_000_000   # ~22 billion SHA-256/sec (RTX 4090)
        gpu_pbkdf2_per_sec = 15_000           # ~15,000 PBKDF2-600k/sec (RTX 4090)
        wordlist_size = 10_000_000_000        # 10 billion common passwords
        sha256_crack_sec = wordlist_size / gpu_sha256_per_sec
        pbkdf2_crack_sec = wordlist_size / gpu_pbkdf2_per_sec
        print(f"  To try 10 billion guesses against one account:")
        print(f"    SHA-256:  {sha256_crack_sec:.1f} seconds")
        print(f"    PBKDF2:   {pbkdf2_crack_sec/3600/24:.1f} days")


def run_demo():
    """Full demo: create users, authenticate, verify security properties."""
    store = SecureUserStore()

    # Create users
    store.create_user("alice", "SecurePass123!")
    store.create_user("bob",   "SecurePass123!")  # Same password, different hash

    # Retrieve and compare hashes (show salt uniqueness)
    alice_hash = store.conn.execute(
        "SELECT password_hash FROM users WHERE username = 'alice'"
    ).fetchone()[0]
    bob_hash = store.conn.execute(
        "SELECT password_hash FROM users WHERE username = 'bob'"
    ).fetchone()[0]

    print("Security property: same password → different stored hash")
    print(f"  Alice: {alice_hash[:40]}...")
    print(f"  Bob:   {bob_hash[:40]}...")
    print(f"  Identical: {alice_hash == bob_hash}")  # Must be False

    print()

    # Authentication tests
    uid = store.authenticate("alice", "SecurePass123!")
    print(f"Correct password → user ID: {uid}")      # Some integer

    uid = store.authenticate("alice", "wrongpassword")
    print(f"Wrong password → user ID: {uid}")         # None

    uid = store.authenticate("nonexistent", "anything")
    print(f"Unknown user → user ID: {uid}")           # None

    print()
    benchmark_password_hashing()


if __name__ == "__main__":
    run_demo()
```

#### Performance and Security Metrics

| Metric | Plain Text | SHA-256 | PBKDF2 (600k iter) | bcrypt cost 12 |
|--------|-----------|---------|-------------------|----------------|
| Server hash time | ~0 ms | ~0.001 ms | ~150–300 ms | ~200–400 ms |
| GPU guesses/sec (RTX 4090) | N/A | ~22 billion | ~15,000 | ~1,400 |
| Rainbow table attack | Trivially defeated by salt? | No — attackers have tables | Yes — salt prevents precomputation | Yes — embedded salt |
| Database breach impact | All passwords immediate | Cracked in hours | ~8 days for 10 billion guesses at one account | ~80 days for 10 billion guesses at one account |
| Automatic salt | No | No | No (caller responsible) | Yes |
| Recommended iterations/cost | — | — | 600,000 (OWASP) | cost >= 10 (OWASP) |

#### Discussion Questions

1. PBKDF2's iteration count is a tunable parameter. How would you decide when to increase it, and how would you handle the migration of existing hashed passwords in the database without requiring all users to reset their passwords?

2. The `authenticate` method runs a dummy hash when the username does not exist to normalize timing. Is this sufficient to prevent username enumeration? What other side channels could leak whether a username exists, and how would you address each?

3. If your password database were leaked today, how long would you have before a well-resourced attacker (nation-state level) could crack a significant portion of accounts hashed with PBKDF2-HMAC-SHA256 at 600,000 iterations, and what immediate actions should you take? Consider both online (live service) and offline (exfiltrated database copy) attack scenarios.

---

## See Also

- [networking_fundamentals](../networking_fundamentals/networking_fundamentals.md) — TLS 1.3 handshake builds directly on these crypto primitives: X25519 (ECDH), HKDF, AES-256-GCM, Ed25519/RSA certificates
- [../../backend/backend_security_owasp](../../backend/backend_security_owasp/backend_security_owasp.md) — OWASP A04:2025 Cryptographic Failures: BCrypt cost calibration, applied crypto in web applications, common vulnerability patterns
- [../../backend/auth_and_authorization_systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md) — JWT internals (HMAC-SHA256 for HS256, RSA-SHA256 for RS256), mTLS certificate verification, OAuth 2.0 token security
- [../../devops/secrets_management](../../devops/secrets_management/secrets_management.md) — HashiCorp Vault, AWS KMS, key rotation strategies, HSMs, envelope encryption in production
