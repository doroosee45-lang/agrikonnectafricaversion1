# CONTRÔLE FINAL DU BACKUP MOBILE — AVANT DÉCISION DEC-2

| Élément | Valeur |
|---|---|
| Nature | Contrôles **en lecture seule**. Aucun retrait, archivage, intégration ni commit. |
| Date | 2026-12-03 |
| Orientations provisoires | DEC-1 : aucune intégration. DEC-4 : V2 à V5 hors V1. DEC-3 : archive externe intégrale recommandée. **DEC-2 : ni suppression ni commit autorisés.** |
| Statut | CA7 interdite. Phase 2 V1 ouverte et non validée. |

---

## 1. Synthèse des 8 contrôles

| # | Contrôle | Résultat |
|---|---|---|
| 1 | Les 279 fichiers supprimés sont-ils récupérables depuis `e10e28c` ? | **OUI, 279/279.** Chaque chemin existe dans `e10e28c` avec un blob **identique** à celui de `HEAD`. Aucun commit autre que `e10e28c` n'a touché ces chemins. |
| 2 | Chemin Git, présence dans le backup actuel, SHA-256 | **279/279** fichiers présents dans le backup actuel. Manifeste complet au §3, avec le SHA-256 de chaque blob historique. |
| 3 | Le backup actuel correspond-il aux contenus historiques ? | **OUI, 279/279** (`git hash-object` = blob de `e10e28c`). Pour 278 fichiers, les octets sont identiques. Pour 1 fichier (`app/service-catalog.ts`), seules les fins de ligne diffèrent : CRLF sur le disque, LF dans Git ; le contenu après conversion est identique. |
| 4 | Le Mobile actif dépend-il du backup ? | **NON.** Aucune référence à `Mobile_src_backup` dans `apps/Mobile/src`, `tests`, `scripts`, `assets`, la configuration racine du Mobile, `apps/web/src`, `backend/src`, `backend/scripts`, `scripts/`, `.github/` ou `package.json`. Le backup n'est pas suivi sous son nouveau chemin (0 fichier). |
| 5 | Origine des 528 erreurs TypeScript | **Toutes dans le backup** : 528/528, dans 117 fichiers ; **0 hors backup**. L'alias `@/*` fait pointer les imports du backup vers `apps/Mobile/src`, le code actif, d'où les exports V2 à V5 ont disparu. Détail au §5. |
| 6 | R1, N1 et N2/A-B seraient-ils touchés par un retrait ? | **NON.** Aucun des fichiers de `a057385`, `3b82324` et `1dbbb3e` n'est sous un chemin de backup. Tous sont identiques à `HEAD` dans l'arbre de travail. |
| 7 | Procédure d'archivage externe avec SHA-256 | Proposée au §7, **non exécutée** |
| 8 | Procédure de retrait local réversible | Proposée au §8, **non exécutée** |

---

## 2. Récupérabilité depuis `e10e28c` (contrôle 1)

| Vérification | Commande (lecture) | Résultat |
|---|---|---|
| Chemins suivis supprimés | `git ls-files -d` | 279, tous sous `apps/Mobile_src_backup_20261031_1901/` |
| Présence dans `e10e28c` | `git rev-parse e10e28c:<chemin>` | **279/279** |
| Blob de `e10e28c` = blob de `HEAD` | Comparaison des deux `rev-parse` | **279/279** |
| Commits ayant touché ces chemins | `git log -- apps/Mobile_src_backup_20261031_1901` | **1 seul** : `e10e28c backup: état complet avant isolation stricte V1` (commit racine, sans parent) |

**Conséquence.** Tant que `e10e28c` reste dans l'historique de `main`, ce qui est le cas puisque c'est la racine, chaque fichier est récupérable :

- un fichier : `git show e10e28c:apps/Mobile_src_backup_20261031_1901/<chemin>` ;
- le dossier entier : `git restore --source=e10e28c -- apps/Mobile_src_backup_20261031_1901` (ou `--source=HEAD`, équivalent).

**Réserve.** Ces commits locaux n'ont pas été publiés (état distant inconnu, aucun `fetch`). La récupérabilité dépend donc de **ce dépôt local**, ou d'un dépôt distant qui contiendrait `e10e28c`, ce qui n'a pas été vérifié. D'où l'intérêt de l'archive externe (DEC-3).

---

## 3. Manifeste fichier par fichier (contrôles 2 et 3)

Légende :

- **Chemin** : relatif à `apps/Mobile_src_backup_20261031_1901/` (chemin Git) et à `apps/Mobile/Mobile_src_backup_20261031_1901/` (emplacement actuel sur le disque) ;
- **Blob** : identifiant Git (12 caractères) dans `e10e28c` ;
- **SHA-256** : empreinte complète du **contenu historique** (`git cat-file blob e10e28c:<chemin> | sha256sum`) ;
- **Disque** : comparaison des octets du fichier actuel avec ce contenu ;
- **Verdict** : `OK` si le chemin existe dans `e10e28c`, si le blob de `e10e28c` est égal à celui de `HEAD`, et si `git hash-object` du fichier actuel est égal à ce blob.

Le manifeste brut (TSV) a été produit hors du dépôt : `scratchpad/MANIFESTE_BACKUP_e10e28c.tsv`, SHA-256 `9959956d1886a71cf666222bb219917740e288d91f20745bf084d1c0e8f7f624`. Le script utilisé est `scratchpad/manifeste.sh`, en lecture seule. Aucune empreinte de contenu n'apparaît deux fois (`uniq -d` : 0).

| # | Chemin | Présent | Blob `e10e28c` | SHA-256 du contenu historique | Disque | Verdict |
|---|---|---|---|---|---|---|
| 1 | `app/+not-found.tsx` | OUI | `5f8125b63a79` | `8dfc7fdef068c5004437428094399f13b527f682d9c5d22daebc7d8bccf4b486` | identique | OK |
| 2 | `app/_layout.tsx` | OUI | `d636c2e4cb51` | `50a1899432c810084bcb7fd3dca8c1cf5c45f9a3b99f9a4ca3f4f8ab51d75c2e` | identique | OK |
| 3 | `app/a-propos.tsx` | OUI | `6ef35134f4d3` | `e74461789b111a05be77edddd1f917ae364f35469481b15f11af2c674338cef0` | identique | OK |
| 4 | `app/accueil.tsx` | OUI | `684998ae09d9` | `e0e3beb7cb5e75f3ed569596e8c80209e1df30d82a768c62b97b619bd389e115` | identique | OK |
| 5 | `app/actualites.tsx` | OUI | `b1ea1a94371d` | `12b84d63716d804a2303696ecb6df707cffbaee63362ec3273838b2bc6405d49` | identique | OK |
| 6 | `app/actualites/[id].tsx` | OUI | `efe0c0792b9f` | `7aabffb9299b195e1646daf482408ac2f5839cbf4714b62ca5e66d4047a90d09` | identique | OK |
| 7 | `app/admin/agronomic-ranges.tsx` | OUI | `3e3af3102dc7` | `b43fcb697956a15e8ebe91e4ca5706ce2cc193bd4e44d97c4b587b63fde81b9a` | identique | OK |
| 8 | `app/admin/ai-usage.tsx` | OUI | `27a0e4e448e7` | `ef30287cf917d2f4a5423a4f95b7910a3b4745ba85cbdbbcf0b655646d3d113e` | identique | OK |
| 9 | `app/admin/api-clients.tsx` | OUI | `0c3e3365d28e` | `dfd50298a4f32b6fbf92e28a9165c1aeb885a3dbf0d041ad29a17ca053bdcc77` | identique | OK |
| 10 | `app/admin/audit.tsx` | OUI | `a91fd713f7f7` | `5bc8844bebdc6bb28a529b5dc0b5fc17f86b8d24b9247d515b3724e746fa6e07` | identique | OK |
| 11 | `app/admin/compliance.tsx` | OUI | `fcda6604f8c2` | `192c8c547fca22d9ff77cd4d7030067c445effdfa7dfcf235404b0cf2c8cf8e3` | identique | OK |
| 12 | `app/admin/cooperatives.tsx` | OUI | `12a12cb572d9` | `1423f806010d0193825fc7dba9c731107da14cef8dd48c340049dc6ddae68e1a` | identique | OK |
| 13 | `app/admin/countries/[code].tsx` | OUI | `d65e6a7a0221` | `11938ee35c2c2ee515d12b99eb6776ca6f123d08822ab607caf88251a952b798` | identique | OK |
| 14 | `app/admin/countries/index.tsx` | OUI | `caed1bc679e9` | `b35fc9aca31196d3098bff8caacf7cfba76db47af711d82120d17d16e4be3b8d` | identique | OK |
| 15 | `app/admin/crops.tsx` | OUI | `3f65cf7530df` | `6341a7bf87628d73663a5783c6c93d0091336cd58396eb2fa6f8cab13b381b12` | identique | OK |
| 16 | `app/admin/data-products.tsx` | OUI | `d9c7a992238a` | `b8fe151f6e0cd3c2765df524f57cf315ca7d300771192f6d72e8c07a9287429c` | identique | OK |
| 17 | `app/admin/devices.tsx` | OUI | `81428a116fbb` | `79c66f3b31f1b58e3f48378161bae10da5b2cd7e3e78a6f5b42adcfce0e7388a` | identique | OK |
| 18 | `app/admin/farmers.tsx` | OUI | `a53edf121450` | `ac29f385cc73d69dd60f8f64f90d9636dabdb84042f042e30435ee1e4ae7ed47` | identique | OK |
| 19 | `app/admin/farms.tsx` | OUI | `1454e93234a8` | `3a0546e32a9fca9fba11ab709bdfedb25308ba159723458e1dc0d916174714ae` | identique | OK |
| 20 | `app/admin/index.tsx` | OUI | `ecf8f87fef3e` | `5f0f1432469e297a113d8941d94dead635910164e489dfa806930b276927dccb` | identique | OK |
| 21 | `app/admin/investors.tsx` | OUI | `78c6d4ace3a9` | `ef8172659d9b57f83adb2afd54be50ff9611d8087026954b57c9893c6f75deae` | identique | OK |
| 22 | `app/admin/lots.tsx` | OUI | `ce9203d27b6a` | `b8754064e009c430a7dd4673ae320243134f2891ccd277e4f74957e2fbc69dab` | identique | OK |
| 23 | `app/admin/marketplace.tsx` | OUI | `8310f79d79a2` | `e95d0e78ee732cf2f380fcf16311efad3ac4d0e4b064c7a4d4570021db04c53f` | identique | OK |
| 24 | `app/admin/messages.tsx` | OUI | `ca02a3286fcb` | `db39db8fd8e557ec8b42856a48b2984134f87e00468161a64195a390c2cd864d` | identique | OK |
| 25 | `app/admin/moderation.tsx` | OUI | `dc28139aa082` | `d1d9be4537afa2fabf32c78b38ff2ce48a79db4ffd0c564181d2fbb0fe023f7c` | identique | OK |
| 26 | `app/admin/monitoring.tsx` | OUI | `08ae45729872` | `bd1ad580b7092d0981904187c9ea4a8db0a5ed96b7235fcd960d35ac7d2f2341` | identique | OK |
| 27 | `app/admin/orders.tsx` | OUI | `519c07164f85` | `2d352109bb9f8fde65618f54d6edb3b33381980db231d464bd00f2164468b720` | identique | OK |
| 28 | `app/admin/partners.tsx` | OUI | `9f9b63a74267` | `d2e6833bc85d2dad487023af8f354b957dff5602231a380c783dad6023498bc6` | identique | OK |
| 29 | `app/admin/plots.tsx` | OUI | `22fda6d156f2` | `7307dbdfe61a2031eed0b853169d61f6267aee46c2fdc23e360a8cee9967f18e` | identique | OK |
| 30 | `app/admin/prices.tsx` | OUI | `49c104a383b7` | `f39c802a1ed511353e5b742fd19c7ff2773a64372b6f469057d0bcc846ebf972` | identique | OK |
| 31 | `app/admin/producers.tsx` | OUI | `f03cfe220771` | `bf509a312c2da9f7b55bf50500173f25710d6e2c3f5728727692d0290c1f818b` | identique | OK |
| 32 | `app/admin/productions.tsx` | OUI | `c5ce48692212` | `e49d808b8b1dd2080cac43c39f6606f6c3d0e9c2059271441a6763e263036478` | identique | OK |
| 33 | `app/admin/projects.tsx` | OUI | `da6cc8e97625` | `a0c3617e45714fdb5b7a7a6c12eaf9c31397b0d41f4d1fea84d69c73d4ab43bb` | identique | OK |
| 34 | `app/admin/reports.tsx` | OUI | `5b09dd3be4d7` | `e92d5b6c7d8071c95b8a37547bd8e13bcdf237b55bc9e441d53df8e978769b94` | identique | OK |
| 35 | `app/admin/rules.tsx` | OUI | `896a20b0a3f2` | `b6f6698af89d0f89f3416add201082092f1933f5bec4fd100646dfad62a4a1a0` | identique | OK |
| 36 | `app/admin/settings.tsx` | OUI | `1aa7fc782c00` | `9f4a503b4288b759e8a6b320e3fa1444eb23be41d93d50aab8d75283a7859a08` | identique | OK |
| 37 | `app/admin/sync.tsx` | OUI | `1b31d8f8421b` | `761c75b5720f70768210dace17d388fc4e127941324807febacdd6af75876395` | identique | OK |
| 38 | `app/admin/users.tsx` | OUI | `821166eb1fe6` | `576325f78985035e8105feb66d9cb03d3a1d072a0b8b1e1dada622b0d4bf1b49` | identique | OK |
| 39 | `app/admin/verifications.tsx` | OUI | `20ef66ce1788` | `95b5176858ba8c88463e825c91acdff4fb8e3ea5163aa37ca19a9a291a728ca4` | identique | OK |
| 40 | `app/agent/consent.tsx` | OUI | `4f6d44ba1670` | `e2d12836bfccb066a8e50635d7817b8e78756313fc4c44bca40feee5449c83b4` | identique | OK |
| 41 | `app/agent/index.tsx` | OUI | `f8fe8fb20c29` | `c9aa9660114ef872ff47d11020272524986b5892b1f610d32cda540d4ece1e53` | identique | OK |
| 42 | `app/agent/registration.tsx` | OUI | `8872f51282ce` | `3277c6c567eea2186899fb533cd7541e4c603420c18b600337988fe140d45a9a` | identique | OK |
| 43 | `app/ai/analyses/[id].tsx` | OUI | `a629627a9d3f` | `ec8dd448bfd95ec8d09f6202988af62f8e375f528192099b9f224ddf3336cbd3` | identique | OK |
| 44 | `app/ai/analyses/index.tsx` | OUI | `f5b0a4bb4ec0` | `abeb627b54d22747b523f7dfc4645ef6a12df07cb0e9d5dc0ac22405a1c8b732` | identique | OK |
| 45 | `app/ai/documents.tsx` | OUI | `b610bee50c4b` | `f160a0cd6ae27fff1dccb98cf292d1dc612e4532b52efdc283c95d4eb6958874` | identique | OK |
| 46 | `app/ai/index.tsx` | OUI | `ddb4d17c0688` | `938d8ab31495aac905a82ad3f66527c6c6ccbbe914857793104a3ccfc899738c` | identique | OK |
| 47 | `app/annonces/[id].tsx` | OUI | `9b58e137040e` | `f329f9bd7fb2f553a0e898196110c423bc3e941acb701a4669faafdc7824694c` | identique | OK |
| 48 | `app/annonces/creer.tsx` | OUI | `613d991102d3` | `bb7d37b27e7728593781770abcf8bd62821c432b15231b44b89b88e56e00e350` | identique | OK |
| 49 | `app/annonces/index.tsx` | OUI | `0a0b5691f7e1` | `cb73111416027ac8b15e36d43b77f8e076ece7ac805e8017c34f31cc59246d50` | identique | OK |
| 50 | `app/auth/_layout.tsx` | OUI | `f726e10e78c5` | `38941a4cd82ace2528ee481fbb7cf9f5e304388163499b64295735dd4ed256d3` | identique | OK |
| 51 | `app/auth/forgot-password.tsx` | OUI | `f0e857ebd75b` | `e7aba970e66f7683180b0a9f4dcb6e1ad4a3c878f7f454485ea85418e796f9dd` | identique | OK |
| 52 | `app/auth/login.tsx` | OUI | `8255766103b4` | `afda3fbd023a6c71613d3ea999adf460642c2b8f4fc8dd4b2ed83c7c8f828b0b` | identique | OK |
| 53 | `app/auth/mfa.tsx` | OUI | `5de7124a9fed` | `32332cdb67802e8946c56709040828d11efed41fc035737bf92e4fbbcddddf9f` | identique | OK |
| 54 | `app/auth/register.tsx` | OUI | `550e86e43cc1` | `7b0b47dd25f3b0c94b6216a59f80fa26b5d6e00f9d7cbb63ce078851517d23c5` | identique | OK |
| 55 | `app/auth/reset-password.tsx` | OUI | `0837cd5b4b7a` | `bde81428caa76d8bc521d5c4bb172cf5cf482f302db0bcc8273c924bb50c2ea2` | identique | OK |
| 56 | `app/auth/verify-email.tsx` | OUI | `af017445e6d0` | `8ed9dcf82f22d464c6c606a1c62ad0956388f800a9abbb9e56dd510dd005a73c` | identique | OK |
| 57 | `app/auth/verify-phone.tsx` | OUI | `002140b7805a` | `c703146a0ade3db69cc2f7e22e9685f8c870c4be3a4fa793da69e6eebf63f13c` | identique | OK |
| 58 | `app/contact.tsx` | OUI | `5e54d555bc30` | `50f0959c6766c4e3de8036a6d5641c7327147ca6e32ba9a34defbe6835706f07` | identique | OK |
| 59 | `app/cooperatives/[slug].tsx` | OUI | `710b37446cec` | `c37ab829967aeba7af5d30edb26230b411101b7b9cfecde8083c71251c57fed7` | identique | OK |
| 60 | `app/cooperatives/index.tsx` | OUI | `7c9a3dd9b819` | `1eebc23091090685b84b40e02a78748474316cd6055fed3166bf41c47628523e` | identique | OK |
| 61 | `app/developers/docs.tsx` | OUI | `c35dcda4c3a3` | `0e4c12056a3d74b392e7d1b1245ca95c48662a7fac8cc7f9e249041cab03a761` | identique | OK |
| 62 | `app/developers/index.tsx` | OUI | `8398a8a55c61` | `f00b07eb10021112e1d1eccb357405bf63e73c40f40440ea11036e1b27feaabb` | identique | OK |
| 63 | `app/developers/keys.tsx` | OUI | `013953133e77` | `a934c79caa01c0803b70717c1ff8af5b451cbc29a777f74e45805533d8d7f194` | identique | OK |
| 64 | `app/developers/usage.tsx` | OUI | `81ed3af491ce` | `9eb53324546236a167a0393e4708367bea90735062d577c658c0f5aaff7b39ec` | identique | OK |
| 65 | `app/explore.tsx` | OUI | `3d7168e82cbc` | `c0bfa0883d4ce11a89a3261dfee1f1842a18bae29859b96718e34d736636c4c6` | identique | OK |
| 66 | `app/faq.tsx` | OUI | `f2a3222497d9` | `866297b4c541a3155fc13d5f6cb456439a351641ad4ffd0f731266e50d755407` | identique | OK |
| 67 | `app/farmer/_layout.tsx` | OUI | `dc8a5d28a5af` | `430d8adfd30c0d866080a06e72098d5848f0e29b1e8bae21a6a2f85e3385fcbd` | identique | OK |
| 68 | `app/farmer/alerts.tsx` | OUI | `3b408f6fe61d` | `3bc7f8ce9fa43f484a3c877059a3052f682f1ec3195e7242ccb2629ed1971b85` | identique | OK |
| 69 | `app/farmer/certifications.tsx` | OUI | `648f00c4b499` | `e6256ab735499452f44a08f9466299071d384780615f9a7d990deff019e3c98f` | identique | OK |
| 70 | `app/farmer/devices.tsx` | OUI | `500247ee4757` | `5812748215197b02db09656aaa7a5d364d0a77264d6e9f95b257d8decfed9517` | identique | OK |
| 71 | `app/farmer/export/[id].tsx` | OUI | `36f85df75a2e` | `2d917c8a64b260b965003ccbb95b3b72bd99c5ea2c5624551a419af374f28e00` | identique | OK |
| 72 | `app/farmer/export/[id]/documents.tsx` | OUI | `116d05ebb6cd` | `284153f08c3436037a64b75c90257b0e0765b725d895813813e1404d70159735` | identique | OK |
| 73 | `app/farmer/export/index.tsx` | OUI | `7769d3d14112` | `c57758606b7362c2e200c0c2120ee08ca5a05ad798b9543f54c8cc0192ab1fd1` | identique | OK |
| 74 | `app/farmer/farms/[id].tsx` | OUI | `666cdc090051` | `73f9479d637da80c0fd7ec6b00e76b41cf24fe1129ed268d176fa878f97cf9f6` | identique | OK |
| 75 | `app/farmer/farms/create.tsx` | OUI | `c32067cfd54f` | `0cecccebfb4e172eab437355672a7c4bc64a08491b5792e4f3f6c77b8427256e` | identique | OK |
| 76 | `app/farmer/farms/index.tsx` | OUI | `74f005c87a17` | `ebadc1b6243c209baa2e0ae72f7e2031e448ad62dad4f7840a186c9a04c85864` | identique | OK |
| 77 | `app/farmer/gallery.tsx` | OUI | `7fe403231881` | `a0432917e7d545b512d8796f1458812505b948c889348554bbb47d13d988c9b2` | identique | OK |
| 78 | `app/farmer/index.tsx` | OUI | `69e3193e7a3a` | `a8c2e68f0b82798abc7c92eb8d234cea3fcce6309a7fbb9e8ace4584b7c20f1a` | identique | OK |
| 79 | `app/farmer/inventory.tsx` | OUI | `01982bafb798` | `bb9685999cda413d68d6a922e98fa845cd833501b2b790ba3045cdfd239018f5` | identique | OK |
| 80 | `app/farmer/lots/[id].tsx` | OUI | `96d79d0ff171` | `f1551f4ca305577a1af29c1b6aaf8ec017328be421839a24f925d30b47501bfb` | identique | OK |
| 81 | `app/farmer/lots/index.tsx` | OUI | `02cc88f45c2d` | `8838416399f644617e594aa28f6b27bdc3842c0936a1f22f99c5807cf50a46c2` | identique | OK |
| 82 | `app/farmer/notifications.tsx` | OUI | `b70441411198` | `2d0902ceb5e39854c502eb2f84e336969ba1df649e62d2d16e05e9e135ceea10` | identique | OK |
| 83 | `app/farmer/orders/[id].tsx` | OUI | `1b3f868da906` | `c35df97004320b938a0e7ee2a40d7664299612cf241c23fc543689ab54f5878d` | identique | OK |
| 84 | `app/farmer/orders/index.tsx` | OUI | `6f4f1fe9db11` | `190998197ce6409cb7cc6999e730c83dbb1d45b17e739b8398e11f6940514393` | identique | OK |
| 85 | `app/farmer/orders/invoices.tsx` | OUI | `b74a27340172` | `5c343cd416872eca7bcc7790a6e4d5023757d969f35c8a621cc308266f802c30` | identique | OK |
| 86 | `app/farmer/plots/[id].tsx` | OUI | `1e379a16e73a` | `30d96217e881a9acc80410e4383c300e2ad45cad0bcfcad793e523ee860b8535` | identique | OK |
| 87 | `app/farmer/plots/[id]/plan.tsx` | OUI | `651f81d5be1c` | `2b75a3a82e0a0e7c1d84bd9b977ab61490c7f8ecb780f7f4063421c0b3c9c202` | identique | OK |
| 88 | `app/farmer/plots/[id]/precision-report.tsx` | OUI | `7565f1e50daa` | `a6eaa81deae049436f878de63b71c02e5e0666b4fdda795c95a47201948a142e` | identique | OK |
| 89 | `app/farmer/plots/[id]/recommendations.tsx` | OUI | `421327518ee6` | `0cda06f4c331e14a92298943bad6bb30354b80f3e9ba108b43445fd613e6ec18` | identique | OK |
| 90 | `app/farmer/plots/[id]/rotation.tsx` | OUI | `ce8fca6cb922` | `37e9a452446093608abdf7deb7edcebc2f60435b0e4f5d995c997e70430244b3` | identique | OK |
| 91 | `app/farmer/plots/[id]/satellite.tsx` | OUI | `e909e2f467f5` | `96a4b81c021f3fcd555a4e9459fab9921a0be83fd132710add005094890ac97e` | identique | OK |
| 92 | `app/farmer/plots/[id]/sensors.tsx` | OUI | `af75bee8b528` | `4541558e2271c3fb29a8e6a5f55c9b7ebf2ecaaabc9618f17aa08cabe2d02c6e` | identique | OK |
| 93 | `app/farmer/plots/[id]/soil.tsx` | OUI | `3bffd92a37db` | `4c38ccb6efc0ba491f6ed9a2107f19ae19891b1b02442746db2110aa6e788029` | identique | OK |
| 94 | `app/farmer/plots/[id]/zones.tsx` | OUI | `e92b80a9c90d` | `5aeaa813a5d1baa499a334aa282a1e940f49dfac8c4972539eaad9c574b204bf` | identique | OK |
| 95 | `app/farmer/plots/create.tsx` | OUI | `85423a85a770` | `c983199b61e370a0071d668a4bd33ed84fd6083d3c73d52c0e375d2aa5e51997` | identique | OK |
| 96 | `app/farmer/plots/index.tsx` | OUI | `3e6933fa7ccc` | `2b8db0f6dedbe8cfdc300f380e40d84be5383379fd766b8e326e106a37c3f8cc` | identique | OK |
| 97 | `app/farmer/productions.tsx` | OUI | `d8446679416d` | `131664865a95f2457a99609fa57c3b5ba811003d072efcbd1047a4a679e71d9b` | identique | OK |
| 98 | `app/farmer/profile.tsx` | OUI | `293aee719e6f` | `2fea77e3b183df480521f2cd6d0814596920b15dce99d4cfd0954a4e2c8a0af9` | identique | OK |
| 99 | `app/farmer/projects/[id].tsx` | OUI | `d47e53d71b7f` | `6510df250cf9f119cf91b86927622be21fc7654082590f949cbd27726e1ca6a9` | identique | OK |
| 100 | `app/farmer/projects/[id]/access-log.tsx` | OUI | `bff3a9abb0fd` | `551e17c618285b336fa5cf9ada48edcafa6308ce80d7dc61e6983e65348f8590` | identique | OK |
| 101 | `app/farmer/projects/[id]/dataroom.tsx` | OUI | `ce63de90fc41` | `3461a84aaf94adabf8a409024a3822b21ddb2b62352ffbc5006e2c0d9817a8f1` | identique | OK |
| 102 | `app/farmer/projects/[id]/reports.tsx` | OUI | `f576cf99487f` | `cc03d51cb575c8d958ab32f75a0c8815c76b8fd998c09db2b634c4bd687eb487` | identique | OK |
| 103 | `app/farmer/projects/index.tsx` | OUI | `c6176c633a0f` | `9a63b298bc6250aa6957a4441f9c31bd26ceb2a9d2eb6a3443c25799cdbbaf74` | identique | OK |
| 104 | `app/farmer/projects/new.tsx` | OUI | `288bea1ae174` | `6bd70d910e2a5e0d7579b17e7c9bb02a13245964785bafba5c95979eb330a9d2` | identique | OK |
| 105 | `app/farmer/public-profile.tsx` | OUI | `1983ab2a0b1f` | `d39c637e6f04edd1114669f600588c27ff0d841d1a3390dfea8a05f45f521af4` | identique | OK |
| 106 | `app/farmer/reviews.tsx` | OUI | `7a22f90d0dce` | `01c3870046dd498175ccd090fabca5e7f6cd2f48707ec812848e3acd3ae4ca2e` | identique | OK |
| 107 | `app/farmer/season-feedback.tsx` | OUI | `e83cb982d7f6` | `d0c275b3257f1ef70899db84a2269ca3f11bec13e876e3108bfe6f306aa4f647` | identique | OK |
| 108 | `app/farmer/settings.tsx` | OUI | `e87229f09176` | `adc48905014b55b4c3821c96115ec65542b040ec3f146a2c7cdfe5d5752a6099` | identique | OK |
| 109 | `app/farmer/soil.tsx` | OUI | `91671461665c` | `829f76c7caf7cfea143506fde8862671c3bc57cff55f87d2813917702841412d` | identique | OK |
| 110 | `app/farmer/surveys.tsx` | OUI | `4bf1acd89a60` | `3a34c86eb7318ebb5d84130d2fcaa828ab7c92591250a5e1a7122131451ad0de` | identique | OK |
| 111 | `app/farmer/sync.tsx` | OUI | `85d55360ed4b` | `c1e858c1c7e01da0ae6665c763ce20b25a5fb986568ac311e97b631e5d0a1338` | identique | OK |
| 112 | `app/farmer/sync/conflicts.tsx` | OUI | `9fcdde028256` | `993adce5f450fd07d58497c903d90f7a3750da744d6cae6d982a4ba49b1387c7` | identique | OK |
| 113 | `app/farmer/transport.tsx` | OUI | `185615a15065` | `d8126da1177fad0cb522bbf52119d8ab2fad991c7c6539688c80e41264471945` | identique | OK |
| 114 | `app/farmer/verification.tsx` | OUI | `233f263cd7b1` | `78098aca025570bb962548165f5cac2c721a7f0a7d7167ebfacab7e8a40ae7b6` | identique | OK |
| 115 | `app/farmers.tsx` | OUI | `a6b864738a91` | `4a1bcc97d925520bf4f7bb31ef76292fb5341a8e570c7dbadf7eb0b8bc26e072` | identique | OK |
| 116 | `app/index.tsx` | OUI | `09cf36280657` | `51376fd0a868f1a05c45db86198bab889599d08b9ca4425d93bece384680b9c3` | identique | OK |
| 117 | `app/insights/[country]/[region].tsx` | OUI | `cce9ea2b8da7` | `53476b1e20ea732fa6e29508240f45f9f462084ebdc402c70f0bf8e4e4e438d6` | identique | OK |
| 118 | `app/insights/index.tsx` | OUI | `d668dbde8526` | `77f3d0dbfdea3d73e82681f95f768a4b3da93c102ee6fc0fd196f1d4ec239ea7` | identique | OK |
| 119 | `app/international/documents.tsx` | OUI | `0039dce1227f` | `38b389626b4c86c0219e9bcfb125c52f9dfa0b6080b4d1190e460c9a5ce112e4` | identique | OK |
| 120 | `app/international/index.tsx` | OUI | `cfe29a0413ea` | `e1992522004018789df358390b957cd4aa409989aebee27adcb7cf161fdf7bfd` | identique | OK |
| 121 | `app/international/orders.tsx` | OUI | `af35853c82c7` | `cfbf9ff99ab14ab8941f81fe496dec0808284a1f1b5071172c291cb50aa8f6a7` | identique | OK |
| 122 | `app/international/tenders.tsx` | OUI | `41b18a2f0010` | `d0eea53d893323dc3a789e0ad8e7d94c12342f673696e7349c332c37dc512172` | identique | OK |
| 123 | `app/investment/followed.tsx` | OUI | `2f60f56388de` | `b241bc74c7d5085132a1f6771d54d14704bb5d462d9d2d719e2dbddd183570ae` | identique | OK |
| 124 | `app/investment/index.tsx` | OUI | `0b8e2addfecf` | `be79c03c217daacd8798470656d1989b398f44467fe36d3656db90f163038d81` | identique | OK |
| 125 | `app/investment/profile.tsx` | OUI | `ffaea1deb4f0` | `f672181e881762a02257eac849c5fc77ace18fab4fd52d53635d624beb27ac75` | identique | OK |
| 126 | `app/investment/projects/[id].tsx` | OUI | `71d7895380bf` | `0b3c2de10f67f634bfc54f2ccbbe459643e4522b1893db4657bc80bdc58ddbdf` | identique | OK |
| 127 | `app/investment/requests.tsx` | OUI | `cd7f39a32801` | `31767759741ea10c63e5dbdcb6e3e66a0a92f56a905e8079b37c52ec74774503` | identique | OK |
| 128 | `app/marches.tsx` | OUI | `a3c51f1c6a9c` | `60fee903757e7a99f7d52172e5aeaedfd41c05ef9100ac9e60767de2edcb6d34` | identique | OK |
| 129 | `app/marketplace/[id].tsx` | OUI | `4b16a13a01ea` | `ca34330fc94b7187126f2f042df19ceeb0ef665ddef30270398011921fb12b5a` | identique | OK |
| 130 | `app/marketplace/index.tsx` | OUI | `73b974a2148c` | `f8cf9990052426b4bf3c7c3479871d1912bb22b2d550c019cbe8e1de9a8cef2e` | identique | OK |
| 131 | `app/marketplace/inventory.tsx` | OUI | `5eb6da00bca0` | `8c1832e6cdabcb2c0468b139f8f2b58b85887f80afe719b1fcade9ab0401b344` | identique | OK |
| 132 | `app/marketplace/new.tsx` | OUI | `dcbfc8e95d5f` | `dd62d4a9040c1580e0b27a49349900bf85945c61a0c5858b4655b4c32d39f514` | identique | OK |
| 133 | `app/messages/[conversationId].tsx` | OUI | `639b25b489bd` | `db9ef2e60c042427bf6ef3094bc4618fce3dd60b59f58e57949cdc96160056f1` | identique | OK |
| 134 | `app/messages/index.tsx` | OUI | `6a3e6ce55dc6` | `32b5318bab4132a8e723eea0ed470d27a8ec51efde594e1adde507808d835eac` | identique | OK |
| 135 | `app/notifications/index.tsx` | OUI | `7699aecdf432` | `c9710361e5ff68a23a7041ee1d890f0b7006172cb7d7e2468f0e9331f454ec7c` | identique | OK |
| 136 | `app/notifications/preferences.tsx` | OUI | `f595c016a32e` | `8e9beb046c9d394019ba44773ab42d5fe315f6830bc07c591106e8b3aa458d25` | identique | OK |
| 137 | `app/notifications/sms-consent.tsx` | OUI | `abd777e811cb` | `842c077641db4d30328f9f777aee984b0ea60afe14f64bed5be47483bf07a715` | identique | OK |
| 138 | `app/organization/[id].tsx` | OUI | `9b3af48b86db` | `037f633b34513eae55bc85053a6ef83f810c4f830beb521ac60082903733d0b6` | identique | OK |
| 139 | `app/organization/create.tsx` | OUI | `593bddbd25de` | `694e01a11b494cfc916a76c91d3ceb93fd6c77fbed782c1a9d1ea48241a22161` | identique | OK |
| 140 | `app/organization/farms.tsx` | OUI | `10fb681fba20` | `a16af12b550cca554de9e34a6b7b439c136a212c9661ed640562e534fdedfd4c` | identique | OK |
| 141 | `app/organization/index.tsx` | OUI | `d66d60d6c7a5` | `b5dbb8ecf0aaeb3d753256545ac0822b0e8d601641a571e1214b30d803486dfb` | identique | OK |
| 142 | `app/organization/invitations.tsx` | OUI | `479797c59b5b` | `1382f6eed6e917ca9017cdeda246eaf76d99f97684dcf08ffbac797a624f49bf` | identique | OK |
| 143 | `app/organization/member-import.tsx` | OUI | `58324f6a864d` | `f9e86d1cd439b5c5ff60adb8bffab638e2c7fc3703564182b6291e0492f244e7` | identique | OK |
| 144 | `app/organization/members.tsx` | OUI | `8304b37525ec` | `8f80a57d60a9788a6a80da0ae1b41038f05c97c292f8ba53b182a285b2781d74` | identique | OK |
| 145 | `app/organization/offers.tsx` | OUI | `e9443c4ab1aa` | `b916c8a9721acfe02b61d38fc1be9f669370b92e2056d05a1cc1577151473c9b` | identique | OK |
| 146 | `app/organization/orders.tsx` | OUI | `ffdcebfc753c` | `584a502487d5c9b558cb03752e6129d76e1687cea25acd09a6641d0f7329565c` | identique | OK |
| 147 | `app/organization/overview.tsx` | OUI | `0894053b3a18` | `1beb14e9bce85ad5ec21fe32d7eb18d65f3335fbfc0ea78d93ba90cab1193074` | identique | OK |
| 148 | `app/organization/production-summary.tsx` | OUI | `1d89177e288e` | `d3bfc235fb5089ea610ef302ffebd0368b42c8b77b82e013c1c7291e23f8353c` | identique | OK |
| 149 | `app/organization/profile.tsx` | OUI | `733c37e93668` | `b1a740cd08bf3ed1b45f1f02cd0bfc424695d853082e0ab5d0ac1eb8c9e382ed` | identique | OK |
| 150 | `app/organization/transport.tsx` | OUI | `297e5a1ed6f7` | `628d91bcc6b41702881b1656639b5f5fe0d1d8d65bcc696c0c147ee4e3d4be44` | identique | OK |
| 151 | `app/organization/verification.tsx` | OUI | `c2693bc940b5` | `19ecc39620b4911aad11443b478489378978f30028beb1b53e43cafd01ff4dc9` | identique | OK |
| 152 | `app/prices/[crop].tsx` | OUI | `4619b944fd45` | `65a23933097c88152c1fd61d8169956a36b864676c4c5c5a18801dc5f69514d9` | identique | OK |
| 153 | `app/prices/index.tsx` | OUI | `d09ceaabc9db` | `ae040b25e4b2d5889d5bbc0d0098ed31884a62f9a3fda313f32caa2ba0605aed` | identique | OK |
| 154 | `app/producteurs/[slug].tsx` | OUI | `6b74953f2515` | `765b4b10f4bde6d61750d9df45b67e4733550c7251cd49a1d144426da681f941` | identique | OK |
| 155 | `app/producteurs/index.tsx` | OUI | `9814d3ac44ce` | `da930b7f04db01fc3bb45c992a83238f8031b7a56ecc4f04e4685c61cea012fc` | identique | OK |
| 156 | `app/profil.tsx` | OUI | `3bdc817f44bb` | `6a7e254867cd4565f000ab9fefd4d9dbad3e9428630f77b9ba9e582334d2aa19` | identique | OK |
| 157 | `app/projets.tsx` | OUI | `84303fc72069` | `5e69c3ad70ffdc09c537c5fedfae0df9aabf35360e3ee6dd1e64730a7f409a14` | identique | OK |
| 158 | `app/projets/[id].tsx` | OUI | `ccfd71a84911` | `442eb8dfa03aeb3b3d66c4ae52bf82f5a4e4885d641fc53f1082f28b63368a85` | identique | OK |
| 159 | `app/projets/proposer.tsx` | OUI | `17a5cf43c8e9` | `1e9cbf41094762a067b407c7157575156e4f0326fa11630acc0ad96017347c35` | identique | OK |
| 160 | `app/public-site/a-propos.tsx` | OUI | `29674d421c64` | `f1c4718293e92e420cc5ffe6ef63d324e95d87096bb6a18437efbc73bbfd5bc2` | identique | OK |
| 161 | `app/public-site/actualites.tsx` | OUI | `e569da2b36f5` | `5f9ae802b1cb1c11589149fc441cfc5d9bc413d99951fb32b9d956be13bf15d6` | identique | OK |
| 162 | `app/public-site/actualites/[id].tsx` | OUI | `05372ba26f00` | `27943e9c192bd88ee0583be64a920a97505abee6fa41c20c0fa4104b4f489b42` | identique | OK |
| 163 | `app/public-site/agriculture/[country].tsx` | OUI | `ec3b8b316e78` | `80e6cb8ca5f6609f4fc131cd15367dcd4e2d92918757988b508147125ca25ad2` | identique | OK |
| 164 | `app/public-site/annonces/[id].tsx` | OUI | `1d96e85edc86` | `1ce3125435048f053c8713005f27cba6140bc580dcb184fcff01842419145890` | identique | OK |
| 165 | `app/public-site/annonces/creer.tsx` | OUI | `f72efad348f2` | `b75cf541a9044fdce0c7127610c2b5a08fc3ef4b3ccd3d32c3e4dee2c9e44ab9` | identique | OK |
| 166 | `app/public-site/annonces/index.tsx` | OUI | `62284787f22b` | `677e34700d891fb130b3a1b21d7a1bc5f0ae8751879dfd6ad7b1cac18dc8a2aa` | identique | OK |
| 167 | `app/public-site/conditions.tsx` | OUI | `16374cd2d7ef` | `5dca812f11fe3c34bf915859e0412a39bcb499c7e04a10589f500cfd9c8b6108` | identique | OK |
| 168 | `app/public-site/confidentialite.tsx` | OUI | `74bc252031b9` | `38dc944743b0e0670b9055e9ac045bcae7663af2baae88d69673326bfe368514` | identique | OK |
| 169 | `app/public-site/contact.tsx` | OUI | `5c16c7eeed6f` | `131279ab7599716aa08511eef50f0aaa51e2e2012b4ef8d8f4163e5d1106ecf3` | identique | OK |
| 170 | `app/public-site/cooperatives/[slug].tsx` | OUI | `851d28618908` | `638fe4c060758339ff67353469b9602a384ee82c1f482c596a4175d5a000457c` | identique | OK |
| 171 | `app/public-site/cooperatives/index.tsx` | OUI | `4c75a98d930e` | `1b2b81ecc8a3b21159edea2163edc38b1a87372b05df831a40b9468d8cde9fcb` | identique | OK |
| 172 | `app/public-site/country-language.tsx` | OUI | `79dd07f4906d` | `da656ad3006d4b9eaf5ac38c73b566fff0aa5a0150f98868e92bce8e3ccd9eec` | identique | OK |
| 173 | `app/public-site/creer-profil.tsx` | OUI | `2108a2a69bf1` | `eb48d2af23eadd86d634c79481b310ba4d907eaae458568d54cfadc0c0d03b48` | identique | OK |
| 174 | `app/public-site/data.tsx` | OUI | `c987b22a2a36` | `2b93985d248c502e5786424226353aa8250033aa66ef76bb230a6ef6868f5846` | identique | OK |
| 175 | `app/public-site/faq.tsx` | OUI | `f657e725fca9` | `46c4661f82990f8ecaac3b6eda317edc92f7d10ece58e5bff57b86e0be00d9df` | identique | OK |
| 176 | `app/public-site/farm/[slug].tsx` | OUI | `5b1c3ec2a0c7` | `f4a364f931565ae1dc97c49b040ee1c2aae8ad572ebe6ae49e67b5e41200160f` | identique | OK |
| 177 | `app/public-site/farmers.tsx` | OUI | `85f1c0a23e94` | `5c224100267e1534b16418f1240430d2c48b44cc6105d40bcce205a935379809` | identique | OK |
| 178 | `app/public-site/index.tsx` | OUI | `af56a47ec094` | `dcaf0842adeb5e7afbe3b705e971b4abc01efc63ccc1320c43ed306645cf1762` | identique | OK |
| 179 | `app/public-site/lot.tsx` | OUI | `8b6dff19b9b5` | `af04265961356e167c71c39fd4243802262952e86026978a67187852f01a3c0c` | identique | OK |
| 180 | `app/public-site/lot/[code].tsx` | OUI | `251360c74bb4` | `3a7481ad89370b7717edc77d446ceadb4f9eb12fad281f03cc5998a867a402d6` | identique | OK |
| 181 | `app/public-site/map.tsx` | OUI | `124b90decf1e` | `69f46d59988022d11cffb0b683294a1f8a0f0956dd099eb335ba056cb2ac3fa8` | identique | OK |
| 182 | `app/public-site/marches.tsx` | OUI | `1cb59a5162b0` | `75b35a24d66f3d2581c3d3d5df268bbf9247b749520562814d02df0f7078e8c6` | identique | OK |
| 183 | `app/public-site/mentions.tsx` | OUI | `f68406ab8a58` | `a84500072b8f7b95dfb5648862ae47d5ac406fe57a02c9636c4260b045a6a72d` | identique | OK |
| 184 | `app/public-site/producteurs/[slug].tsx` | OUI | `b7598df16b0d` | `2020c82962ba231d8dda9c8725a71d46714fb7c0357729f64e8530a34f6dd7da` | identique | OK |
| 185 | `app/public-site/producteurs/index.tsx` | OUI | `675027e7d979` | `443f23fcb59d164456abdddacc535da489eaa80393534a7443fbbea94d880c90` | identique | OK |
| 186 | `app/public-site/profil.tsx` | OUI | `966bd7bff00a` | `318d432ad607b26d628d0a7a16c7d6b5b9919c95b19ec9beda5165592c0751c4` | identique | OK |
| 187 | `app/public-site/projects/[id].tsx` | OUI | `e4925f61aa65` | `7145e0a82fefccf1e72354d789b6991f66d51834cfb925d97b665ff2912873fe` | identique | OK |
| 188 | `app/public-site/projects/index.tsx` | OUI | `a057adda9cb3` | `bccdb6f596d409ac7579a97745d18ba408b8ba33105a3c30f5954e6b585ffbb1` | identique | OK |
| 189 | `app/public-site/projets.tsx` | OUI | `70cc1ebb20e7` | `5afda156ab643c39b2a7952b1f2f3b4d431ce6cd7eea1cd79e1875fbcab2c09b` | identique | OK |
| 190 | `app/public-site/projets/[id].tsx` | OUI | `0ee2c58a0376` | `518205f289cbdb890a8c7fe4bcdc547e033885df9eb162d78a8811b443f45049` | identique | OK |
| 191 | `app/public-site/projets/proposer.tsx` | OUI | `47dbaef79827` | `055f068424326b9bdb6da06c265c2200db6f75b91dd2eb93e2c6abf804862701` | identique | OK |
| 192 | `app/public-site/services.tsx` | OUI | `ccf4822c2c99` | `2f7f3d6e74f986261bd38041a711dbb0a94eadd05f48d478342e80e6d510fb3b` | identique | OK |
| 193 | `app/public-site/sols.tsx` | OUI | `23bcac69544a` | `20d0991056ae3973a06bfdc99387b0b625432f4bc25fcd651950fda92fbd2206` | identique | OK |
| 194 | `app/public-site/tenders.tsx` | OUI | `f2387de29ad1` | `26377e95dc99222da5f83302e4c608bb188c88532ae1bb4515d8456ec471df03` | identique | OK |
| 195 | `app/public-site/transporters.tsx` | OUI | `e2fcc0d4a980` | `a6360eb5b410c78fb0608c209752c53638c2812b18bae8151487e3d2babdfaba` | identique | OK |
| 196 | `app/public-site/ventes/[id].tsx` | OUI | `5c1716846466` | `de7e117f7be4d965b76e0803a378b48fba2119fa735ebb3fd8107f29ed7cd8fa` | identique | OK |
| 197 | `app/public-site/ventes/index.tsx` | OUI | `c7ea04332dc4` | `1ed1bf25a2a54dc53a33455d3ed7225403148710adf9c543a0db488bd3642e00` | identique | OK |
| 198 | `app/requests/[id].tsx` | OUI | `5c640227c93e` | `fac15c559bc087692d13f2efb5602f1c017cd9e2bf29f5fb31d28de2ed34bd9d` | identique | OK |
| 199 | `app/requests/[id]/matches.tsx` | OUI | `af250a432ac6` | `55c081adb73092ad6731dbed3811defc2842e7bedaa5a5ad22c72f9d792b69e7` | identique | OK |
| 200 | `app/requests/index.tsx` | OUI | `ca8eefb4129d` | `3e98d10c6b35c12d5ff7b9a2c0a2c5461007bf28f23daa99d24819c701c7622e` | identique | OK |
| 201 | `app/requests/new.tsx` | OUI | `37293c6d5ead` | `4f5b93635a43825e7e51cb768425dd6798d4a0690455c89ec0bd96a74dde6f40` | identique | OK |
| 202 | `app/reviewer/checklists/[id].tsx` | OUI | `d1c74cb627c4` | `a76d86ec32f1bfe7bed8a287ac2118075d735784a74c9c92818d559be48d0854` | identique | OK |
| 203 | `app/reviewer/index.tsx` | OUI | `2bbd7de7ad78` | `f7d02538cb844a329e6dc4cd0980cfd56950bce003e9b04b67476a3f534123cf` | identique | OK |
| 204 | `app/reviewer/missions.tsx` | OUI | `d9079546f38d` | `b97267147e6c3f109741956d2e817d0daff50524344fbc4067a90959f8501297` | identique | OK |
| 205 | `app/service-catalog.ts` | OUI | `e0c91d289a81` | `5500674f113546f24f2e95a365b9b896f90290b75656a06a1068630e14a7e3dc` | identique après CRLF→LF | OK |
| 206 | `app/services.tsx` | OUI | `d2f991bb6d7a` | `113b51b37c71b25ffe2dca74b92ec48a7257d4ea99fb77c8da5901fa3e9230ee` | identique | OK |
| 207 | `app/services/[serviceId].tsx` | OUI | `008a1ea39dd6` | `ce213f1dd1bb779191d9c52c74280194c66b82ede7b20dd31117cd3592acf917` | identique | OK |
| 208 | `app/tenders.tsx` | OUI | `1ac2a8266fc0` | `0f11064d8fe4ecd46f891f21499970ef05f8a62e6913fd2c24820df8759827fd` | identique | OK |
| 209 | `app/ventes/[id].tsx` | OUI | `48ba3216b203` | `92e570973899c9e25003aa68465e83f0b64465aafd75053268490b5e90c71952` | identique | OK |
| 210 | `app/ventes/index.tsx` | OUI | `ab4123572d5c` | `a148320f3d7f2ace4d6b18e0df5e0a685cc80123c943447415691d27f05aeaa9` | identique | OK |
| 211 | `app/weather.tsx` | OUI | `575d771c577e` | `6b57e0d46f4fe0f2b2091de8d49fc2a86fcd92b4b704571c70686c8b333b085d` | identique | OK |
| 212 | `components/app/AppHeader.tsx` | OUI | `7199a79986cd` | `f54926eb94232b98b2ce617486a245a60bd7ae69f33e9634066a27435a47344f` | identique | OK |
| 213 | `components/auth/AuthShell.tsx` | OUI | `f257b6ca966a` | `3f8726f0379d9db3b05e03dcf06cfc3323f036ab385594957b395c358881ce66` | identique | OK |
| 214 | `components/farmer/FarmerHeader.tsx` | OUI | `373137d87903` | `0ae062fdfd2d239090f638d8483900c62704bd5e18704ebe97d310aa84b8e7fe` | identique | OK |
| 215 | `components/farmer/FarmerTabBar.tsx` | OUI | `7046dd659082` | `b3ef40e6a2e64cfc1c894beeeaeee36f7745090331b266f4143bf85553c2973d` | identique | OK |
| 216 | `components/farmer/PlotScreenHeader.tsx` | OUI | `751a8df22ce1` | `02e3bf79332607615e44ef66645a3ea0d39725490901951a7ee758466ade7be9` | identique | OK |
| 217 | `components/farmer/RecommendationMethod.tsx` | OUI | `e555a49ccd9f` | `6f9aff579076356f080ab6f5cc4c3b9085925c28d72104b1e56a12e013972b55` | identique | OK |
| 218 | `components/farmer/SoilModule.tsx` | OUI | `0ce688880691` | `3e75fcdab7ac18478f19b6966fba5fe6ba06b952a2d8f38e8d8f0f9a73e316f8` | identique | OK |
| 219 | `components/public-site/FarmCard.tsx` | OUI | `37521af1b0fd` | `76e98e3338d530ad84179edc6fd17ebe7d31b30e001ee72ba693c0b8330d151e` | identique | OK |
| 220 | `components/public-site/Logo.tsx` | OUI | `a48a62956e9d` | `611a17d1602202ae793302616bc44a364f4593701950c358beb0e7d0ae104eba` | identique | OK |
| 221 | `components/public-site/Navbar.tsx` | OUI | `ce1b6de80fa9` | `604252817a42922a39c9fa8c418edcadad31a8c44c0b61da86d033cad2479d21` | identique | OK |
| 222 | `components/public-site/PublicFooter.tsx` | OUI | `f17e4d5ed6cd` | `024e18f9b7a33dbc19296e8a8ba956a8ef135ed52c84f50b15bc87c77c23be15` | identique | OK |
| 223 | `components/public-site/PublicShell.tsx` | OUI | `c181c3a7bbb3` | `a05dcd209f1ddcee2dad32c43535933da93295d00346be6238cb764f093aa906` | identique | OK |
| 224 | `components/public-site/home/ClosingSections.tsx` | OUI | `90d4865c550c` | `2e3bb5ff2aa0ec77fe966a689fd6cf5c651908c381e79d2edd66bb4ae0e567bd` | identique | OK |
| 225 | `components/public-site/home/DataSections.tsx` | OUI | `1ef2412c9149` | `4f62a7097289823df0972cdb27dcc4b41226ebfa50f96ff5d3aeb8e19eaa5a7b` | identique | OK |
| 226 | `components/public-site/home/Hero.tsx` | OUI | `420109c50cc4` | `fb4ca0886919b00fb8dcb6048a7f4c40f49f57e71c48e53628d5d581dd81b0db` | identique | OK |
| 227 | `components/public-site/home/HeroCarousel.tsx` | OUI | `5c57a64c4fc3` | `1af61e1628d3e6a1627c3c0ba5a0c2b025bf99d42176b645da182c7fac97d1fc` | identique | OK |
| 228 | `components/public-site/home/MapAndFarmers.tsx` | OUI | `9d9ffdbe8f33` | `b69e6844b73b2c7b3549b7d5326e93c33d552987a66b3f4b541c8df1c62a123f` | identique | OK |
| 229 | `components/public-site/home/ServicesSection.tsx` | OUI | `993abfa9f081` | `0eb4a9e00aaec4b8b361721cb6687a26014925d19a7e6cec7f80a9a4e3dbb4cf` | identique | OK |
| 230 | `components/public-site/home/TrustAndStats.tsx` | OUI | `ac3b52949b3b` | `f24950f50adefef9920982f4c8564feb595d9568386a2e15027fd47a301cf1d2` | identique | OK |
| 231 | `components/public-site/home/WebHomeSections.tsx` | OUI | `a124c0794f7e` | `8ddc4391bbee59f8d91a9c20a006a23a25b1099e8e84062f1076de36bee9d121` | identique | OK |
| 232 | `components/ui/Accordion.tsx` | OUI | `ed5d6b2a2898` | `b98252ceac4308a4e36927a918fdc1624d5c9aca2e77244526d986cfead25254` | identique | OK |
| 233 | `components/ui/AppImage.tsx` | OUI | `107364082835` | `aaaec5711b3cc7d2f7633f0f32943f9cc06de4ae1e7f35380a0d9ebbee5a9746` | identique | OK |
| 234 | `components/ui/Button.tsx` | OUI | `1a0950b66d12` | `23efc29d9215a5ce8d0bf4bee1c9003f957495e0ee3517be340935bd8e401418` | identique | OK |
| 235 | `components/ui/Card.tsx` | OUI | `18dccff353d3` | `8838f42d3bf8b61bffe1a65762e8febb3f5eeb7f64a704a9a9307a95058ce0b1` | identique | OK |
| 236 | `components/ui/Chip.tsx` | OUI | `841e8b637be7` | `2d81ca36e44f9ab782b228abf57c244e68bb70eeef4d5772e09c4df70e619064` | identique | OK |
| 237 | `components/ui/Divider.tsx` | OUI | `c35a1a8162ac` | `dce73d210c52e450dee31da3f5b9e53efec5d22814bb6b4e32335dcb86ea07f2` | identique | OK |
| 238 | `components/ui/HeroBackground.tsx` | OUI | `fbff2cd2b1e2` | `aefe20e034b7ab94b9c72056c517b0910e33c8eb10d2d2e8b7523fd69d6041f3` | identique | OK |
| 239 | `components/ui/Input.tsx` | OUI | `c866d4718da2` | `0b8a0ab689c2ff596e76aefdb0d82d295c9bacbefff3c63748467a9177150990` | identique | OK |
| 240 | `components/ui/MapPreview.tsx` | OUI | `696833089e5e` | `b8e64c9ddc336aaf547047e51b9fc51d14d5d675d03e39339d019160afd9cc0a` | identique | OK |
| 241 | `components/ui/Marquee.tsx` | OUI | `daeb900c7f40` | `677c50391ab6c016307ce2553ea91a5d56bf719e8ee2c2956b23340b97964f28` | identique | OK |
| 242 | `components/ui/PressableScale.tsx` | OUI | `5c9cdeca28f9` | `63b501075145f647f5b5ad9d4aaa61ce08d0185139a3aabc3b9c878bd703bb81` | identique | OK |
| 243 | `components/ui/Progress.tsx` | OUI | `21cdbd7c8f6b` | `b97d76f47691b554aa22f0d61658cd3c51838974916f96a37c659cda0debe382` | identique | OK |
| 244 | `components/ui/ProvenanceTag.tsx` | OUI | `719086184bfd` | `121f27f3c06382622d5e72e94473c41a277e176921018fa311fdce0c490e416c` | identique | OK |
| 245 | `components/ui/Reveal.tsx` | OUI | `37e2f767cb0e` | `14d147b78bdac92595231b008e66df0092a71324cd126050a59d35a34e093efc` | identique | OK |
| 246 | `components/ui/Screen.tsx` | OUI | `9904dfcc3d5b` | `86b2ec091fd6b7b88dd64ed77bd8aaa92cb0f47adb67bdab1f235e1f11f7f495` | identique | OK |
| 247 | `components/ui/Section.tsx` | OUI | `cedf8fd64e37` | `d8dc017a2086c11f83faea9c1e1c96945fd6151f37921c4581870a4cc54ecd67` | identique | OK |
| 248 | `components/ui/Skeleton.tsx` | OUI | `189ecef3361a` | `85b55aca6f7f3151c5895302bd64d6d6adadd781954fcfa820fb24eae51e6e49` | identique | OK |
| 249 | `components/ui/StatCounter.tsx` | OUI | `c9f1502e9bfb` | `a4d952df7e50b4428802e788dbd87a669426626a67899411354c16c55990bcac` | identique | OK |
| 250 | `components/ui/States.tsx` | OUI | `386ea371e65e` | `d99c965f13f6515c9f203fe127267814cf84a5cc52b8e8c21f58e4ede0439b6b` | identique | OK |
| 251 | `components/ui/Text.tsx` | OUI | `86d1c0176021` | `a9c8bf21aec01e247211187f388d5de1fea00d2a03fae9fc5fc3c9ca381b5acd` | identique | OK |
| 252 | `components/ui/index.ts` | OUI | `6d99e264a28a` | `418c59220bffa31038fb5b0627b92d089d0b96de0f96ea503d0e4ca8e8635d0c` | identique | OK |
| 253 | `hooks/useMouvementReducit.ts` | OUI | `2c77bedc64b5` | `b03fdcdf13de8a1405278a0328cacfe3498f23f84b0636fb3e44822758be9462` | identique | OK |
| 254 | `hooks/usePublicData.ts` | OUI | `318612295a13` | `8d95d766599f11b1d45a42d13c4ec6dfda91857d99d731ce42383167ddf47206` | identique | OK |
| 255 | `i18n/en.ts` | OUI | `6ad3cff0bfaa` | `47036ff41215e04dbd59a9f2351ec3c398dd290d78a7e65b7844de15cf3a3082` | identique | OK |
| 256 | `i18n/fr.ts` | OUI | `b43d69352e9e` | `e3cc87b8fbd701d4148298c922b4fe04f48b05c9b6436de3e9203a3eb355ea98` | identique | OK |
| 257 | `i18n/index.ts` | OUI | `1db9e8d29a5a` | `d78bc15e8879eb9757f41ee59e983e0fd23e0e97d3616d0b3c4e80a0bfd59cd3` | identique | OK |
| 258 | `lib/config.ts` | OUI | `b56d0537434e` | `736e61b68e9aedef1dd424453b961d9489f57c74a85959d7ea680d9c923c0d75` | identique | OK |
| 259 | `lib/faq.ts` | OUI | `af0cc59df5e2` | `595c061395d2ae9fe51de16b832a2d386b518c22ce5dbe01ae16653da30ce03a` | identique | OK |
| 260 | `lib/format.ts` | OUI | `a03993caf21d` | `ad5fe281bbdb656c9fedad3e3ca0477bb7b9fc0e2e73542f5c939fad4b058e96` | identique | OK |
| 261 | `lib/phone.ts` | OUI | `e40a19b49eeb` | `7c8d0983654e0fe36fa0461da02deee98b2796d8c05072550a6725f35d43643d` | identique | OK |
| 262 | `lib/platform.ts` | OUI | `020b4300e4df` | `f603c22be984257d382a5429e830bae96a071b5aca535203191a62a30bc34b50` | identique | OK |
| 263 | `lib/secure-storage.ts` | OUI | `3fcef797b5a7` | `4a9d688feeb8cafb1d7e29ce779b04141cce6cb58f41cd279d052bd193f2a1a6` | identique | OK |
| 264 | `lib/service-catalog.ts` | OUI | `5eefd877e2ea` | `6f2b67759f1765a902564071be790cd346568519ca86b9313ef6556c84dd9d33` | identique | OK |
| 265 | `lib/ulid.ts` | OUI | `dbaa657bc1bb` | `4f09d9de1cbef8ade880207346bf92a7a05077247686f7d273bc6eea8dcc584b` | identique | OK |
| 266 | `services/api/endpoints.ts` | OUI | `c02af5a0f9f5` | `f2ba6859fe303f433c1cb1fc01803206297d84c80ebd5c96e1923eba49d252df` | identique | OK |
| 267 | `services/api/http.ts` | OUI | `8418df795d11` | `408b86be966626ef86b06f51c9eb80c70f7f1ba8d2d7b865acb36f726b6c9f68` | identique | OK |
| 268 | `services/api/session.ts` | OUI | `5bc82ce1dcfc` | `d7ab83bc69b67b20fecab9cdaef075369bfc16d75080a018037c851d8d679ab0` | identique | OK |
| 269 | `services/api/types.ts` | OUI | `3e087fc6690d` | `6356db48013e52deb0e7da45a4645895d74ae38b36416fcea87e1b51f8dd30b8` | identique | OK |
| 270 | `services/query.ts` | OUI | `032bf4955611` | `7b8e6fa5602c45d3787a70f93b10ff1cf529c7c25755f1a84a7d33d855418330` | identique | OK |
| 271 | `services/realtime.ts` | OUI | `09c15779b3b3` | `feb29a099d2be98a53f157e30f12249a1a3db7256c073cb2b9bcb9ae23adc225` | identique | OK |
| 272 | `store/auth.ts` | OUI | `0546abe3d43e` | `d120482b69fe7444d33467902dbaf1bf700dd4d9a71123ea87efbe8b118d7023` | identique | OK |
| 273 | `theme/agrikonnect.ts` | OUI | `207e7246d962` | `1f023273794546a8f9c0a160a6d53683b7175b941e3e1c780ebb810bbbb2e0a6` | identique | OK |
| 274 | `theme/colors.ts` | OUI | `29ae1ef52cae` | `b04dded70edd1833497d2f896df021f3ded0b7cd48a52fc6a3356fa560e6a675` | identique | OK |
| 275 | `theme/index.ts` | OUI | `cdc5dcf6de9f` | `e20e4ae91c8e7110069beb6747a9352b33db59e64fcdb3a3a441777ff73828d4` | identique | OK |
| 276 | `theme/motion.ts` | OUI | `89ab6ed563d3` | `3c4748b31707e0f21328cc89eb6d5625b9925d0d1c02a4b89ffd2836a67558ad` | identique | OK |
| 277 | `theme/shadows.ts` | OUI | `569d49e4b94b` | `f916cbb5a6521027f8cee3322c2cba2c63f9fd3b062bada7c8cf4447cf50a770` | identique | OK |
| 278 | `theme/space.ts` | OUI | `5eb678ed7288` | `64cff6e836ae0085de3a432c46846d97890bd44ca0df8b7e886260550cc0c8e3` | identique | OK |
| 279 | `theme/typography.ts` | OUI | `100552ded3db` | `e345426ec996981ce8a46574cc9f9cd121d44d2671fd0f3de096bf3fa13cd2af` | identique | OK |

**Le cas des fins de ligne (`app/service-catalog.ts`).**

| Mesure | Blob `e10e28c` | Fichier actuel |
|---|---|---|
| Taille | 6 186 octets | 6 328 octets (+142) |
| Octets CR | 0 | 142 |
| Octets LF | 142 | 142 |
| SHA-256 après suppression des CR du fichier actuel | — | identique au blob |

Avec `core.autocrlf=true` (configuration locale) et sans attribut `.gitattributes`, Git écrit les fichiers en CRLF sur le disque. Ce fichier a été extrait ainsi ; les 278 autres sont restés en LF. **Le contenu est identique.**

---

## 4. Absence de dépendance de l'actif envers le backup (contrôle 4)

| Zone recherchée (`grep -rl "Mobile_src_backup"`) | Résultat |
|---|---|
| `apps/Mobile/src`, `apps/Mobile/tests`, `apps/Mobile/scripts`, `apps/Mobile/assets` | aucune occurrence |
| `apps/Mobile/*.js`, `*.json`, `*.ts`, `.gitignore` (dont `app.json`, `app.config.ts`, `eas.json`, `package.json`, `metro.config.js`, `babel.config.js`, `tsconfig.json`) | aucune occurrence |
| `apps/web/src`, `backend/src`, `backend/scripts`, `scripts/`, `.github/`, `package.json` racine | aucune occurrence |
| `metro.config.js` / `babel.config.js` (`watchFolders`, `blockList`, `roots`, `alias`) | Seul un commentaire mentionne `watchFolders` et l'alias `@/*` ; aucune règle ne vise le backup |
| Fichiers suivis sous `apps/Mobile/Mobile_src_backup_20261031_1901/` | **0** (`git ls-files`) |
| Fichiers suivis sous `apps/Mobile/src/` | 272, aucun modifié par rapport à `HEAD` |

**Le sens de la dépendance est l'inverse** : c'est le backup qui importe le code actif, via `@/…` (§5). Aucun fichier actif n'importe le backup.

---

## 5. Explication des 528 erreurs TypeScript (contrôle 5)

### 5.1 Mesure

Commande : `npx tsc --noEmit -p apps/Mobile`. Elle n'écrit rien. Je l'ai relancée pendant cette passe ; le backup était à son emplacement actuel.

| Mesure | Valeur |
|---|---|
| Code de sortie | 2 |
| Erreurs | **528** |
| Erreurs dont le chemin commence par `Mobile_src_backup_20261031_1901/` | **528** |
| Erreurs hors backup | **0** |
| Fichiers en erreur | 117, tous dans le backup |
| Fichiers du projet compilés (`--listFilesOnly`, hors `node_modules`) | 273 hors backup + **279 du backup** |

### 5.2 Mécanisme

1. `apps/Mobile/tsconfig.json` inclut `"**/*.ts"` et `"**/*.tsx"`, et n'exclut que `node_modules` et `dist`. Placé dans `apps/Mobile/`, le backup **entre dans le programme TypeScript**.
2. Le même `tsconfig` définit l'alias `"@/*": ["./src/*"]`. Les imports `@/services/api/endpoints`, `@/lib/platform`… du backup **se résolvent vers le code actif** `apps/Mobile/src`, et non vers le backup.
3. Le code actif n'exporte plus les clients et symboles V2 à V5, d'où **102 erreurs TS2305** (« has no exported member ») :

   | Module visé | Erreurs | Exports manquants les plus fréquents |
   |---|---|---|
   | `@/services/api/endpoints` | 92 | `orderApi` (13), `projectApi` (10), `listingApi` (10), `aiApi` (6), `tenderApi` (4), `requestApi` (4), `priceApi` (4)… |
   | `@/lib/platform` | 7 | `RELEASE_TRACK` (7) |
   | `@/hooks/usePublicData` | 2 | `usePublicLot` |
   | `@/services/api/types` | 1 | `PublicLot` |

4. Les symboles introuvables sont typés `any` ou `unknown`, ce qui provoque des erreurs **en cascade** :
   - **335 TS7006** : paramètre implicitement `any` (`strict: true`) ;
   - **42 TS18046** : valeur de type `unknown` ;
   - **25 TS2339** : propriété inexistante ;
   - puis TS2724 (5), TS2322 (5), TS7053 (4), **TS2307 (3**, modules supprimés comme `@/components/public-site/FarmCard` et `@/components/farmer/RecommendationMethod`), TS2769 (2), TS2345 (2), TS2554, TS2488, TS2353 (1 chacune).

### 5.3 Premières erreurs (sortie brute, 15 lignes)

```
Mobile_src_backup_20261031_1901/app/a-propos.tsx(9,10): error TS2305: Module '"@/lib/platform"' has no exported member 'RELEASE_TRACK'.
Mobile_src_backup_20261031_1901/app/a-propos.tsx(115,31): error TS7006: Parameter 'release' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/a-propos.tsx(115,40): error TS7006: Parameter 'index' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/actualites.tsx(7,10): error TS2305: Module '"@/lib/platform"' has no exported member 'RELEASE_TRACK'.
Mobile_src_backup_20261031_1901/app/actualites.tsx(30,31): error TS7006: Parameter 'release' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/actualites.tsx(30,40): error TS7006: Parameter 'index' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/actualites/[id].tsx(6,10): error TS2305: Module '"@/lib/platform"' has no exported member 'RELEASE_TRACK'.
Mobile_src_backup_20261031_1901/app/actualites/[id].tsx(19,37): error TS7006: Parameter 'item' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(24,10): error TS2305: Module '"@/services/api/endpoints"' has no exported member 'agronomicRangeApi'.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(104,16): error TS7006: Parameter 'result' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(111,61): error TS7006: Parameter 'result' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(171,23): error TS18046: 'result' is of type 'unknown'.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(172,12): error TS18046: 'result' is of type 'unknown'.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(311,23): error TS7006: Parameter 'range' implicitly has an 'any' type.
Mobile_src_backup_20261031_1901/app/admin/agronomic-ranges.tsx(311,30): error TS7006: Parameter 'index' implicitly has an 'any' type.
```

Fichiers les plus touchés :

| Fichier | Erreurs |
|---|---|
| `app/insights/index.tsx` | 19 |
| `app/farmer/plots/[id]/sensors.tsx` | 19 |
| `app/reviewer/index.tsx` | 15 |
| `app/farmer/plots/[id]/satellite.tsx` | 14 |
| `app/public-site/agriculture/[country].tsx` | 13 |
| `app/farmer/plots/[id]/recommendations.tsx` | 13 |
| `app/farmer/plots/[id]/plan.tsx` | 12 |
| `app/developers/index.tsx` | 10 |
| `app/ventes/index.tsx` | 9 |
| `app/farmer/plots/[id]/rotation.tsx` | 9 |

### 5.4 Preuve que les erreurs viennent du backup

| Élément de preuve | Résultat |
|---|---|
| Localisation de chaque diagnostic (`tsc` rattache chaque erreur au fichier où elle se produit) | 528/528 dans `Mobile_src_backup_20261031_1901/…`, **0** ailleurs |
| Le backup peut-il **causer** une erreur dans un fichier actif ? Il ne le pourrait que si un fichier actif l'importait, ou si le backup déclarait des types globaux. | Aucun fichier actif n'importe le backup (§4) ; `declare global` / `declare module` dans le backup : **0** ; fichiers du backup sans `import`/`export` (scripts globaux) : **0** |
| Conséquence | Retirer les 279 fichiers du programme ne peut faire disparaître que les erreurs **qu'ils portent**. Sans le backup, `tsc` du Mobile reviendrait à **0 erreur**, déduction tirée des deux lignes précédentes. |

**Tentative de contrôle direct, déclarée non concluante.** J'ai lancé `tsc` avec un `tsconfig` placé **hors du dépôt** (scratchpad), héritant de celui du Mobile et excluant le backup. Résultat : la liste des fichiers compilés ne contient plus aucun fichier du backup (0 au lieu de 279). Mais il reste 1 erreur TS2688 (« Cannot find type definition file for 'react-native' »). Elle est due à l'emplacement du fichier de configuration (les bibliothèques de types sont résolues depuis le scratchpad), **pas au code**. Ce contrôle n'est donc pas retenu comme preuve. Le contrôle direct pourra être fait après un retrait autorisé (§8, étape R-5), avec la configuration officielle.

---

## 6. Commits R1, N1 et N2/A-B : non affectés (contrôle 6)

| Commit | Fichier | Sous un chemin de backup ? | Arbre de travail = `HEAD` ? | SHA-256 actuel (12) |
|---|---|---|---|---|
| `a057385` (R1 / VER-03) | `apps/Mobile/src/app/admin/verifications.tsx` | non | oui | `f7d4fd5cd5eb` |
| | `apps/Mobile/src/lib/decision-verification.ts` | non | oui | `4a33d851e841` |
| | `apps/Mobile/src/services/api/types.ts` | non | oui | `c44fbf56d0d5` |
| | `apps/Mobile/tests/decision-verification.test.mts` | non | oui | `7f01300a7c2f` |
| | `apps/web/src/lib/decision-verification.ts` | non | oui | `4a33d851e841` |
| | `apps/web/src/pages/admin/Verifications.tsx` | non | oui | `8198dd67b31b` |
| | `apps/web/src/services/types.ts` | non | oui | `88c4871a9f7c` |
| | `apps/web/tests/admin-verifications.test.tsx` | non | oui | `0037fc7dbf3d` |
| `3b82324` (N1) | `apps/web/src/pages/admin/Dashboard.tsx` | non | oui | `ce8cdfab6905` |
| | `apps/web/tests/admin-dashboard-verifications.test.tsx` | non | oui | `fc23f7c2b82c` |
| `1dbbb3e` (N2/A-B) | `apps/web/src/pages/admin/Dashboard.tsx` | non | oui | `ce8cdfab6905` |
| | `apps/web/src/pages/farmer/Verification.tsx` | non | oui | `eba9e1e2b3b2` |
| | `apps/web/src/services/endpoints.ts` | non | oui | `1010b1a684a6` |
| | `apps/web/src/services/types.ts` | non | oui | `88c4871a9f7c` |
| | `apps/web/tests/admin-dashboard-verifications.test.tsx` | non | oui | `fc23f7c2b82c` |
| | `apps/web/tests/farmer-verification.test.tsx` | non | oui | `0add09bcfd75` |

Autres vérifications :

- Fichiers suivis **hors backup** différents de `HEAD` : **0**.
- Un retrait ne toucherait que deux chemins :
  - `apps/Mobile/Mobile_src_backup_20261031_1901/` : non suivi ;
  - `apps/Mobile_src_backup_20261031_1901/` : suivi, et déjà absent du disque.
- Aucun de ces deux chemins ne recoupe un fichier des commits ci-dessus.
- Un commit de retrait aurait pour parent `1dbbb3e`, et les trois commits resteraient intacts dans l'historique.

---

## 7. Procédure d'archivage externe avec vérification SHA-256 (DEC-3, NON exécutée)

**Principe.** L'archive est produite **à partir de Git** (`e10e28c`), source canonique, et **non** à partir de la copie sur disque. Elle est donc reproductible et indépendante des fins de ligne locales. Une copie brute du dossier actuel peut s'y ajouter (option A-3).

`<ARCH>` désigne l'espace d'équipe hors dépôt retenu (D-C4) ; il est à désigner. Le format est à confirmer, car un ZIP était interdit dans des consignes antérieures : `tar` est proposé, ZIP seulement sur autorisation.

| Étape | Commande proposée (Git Bash) | Contrôle |
|---|---|---|
| A-0 | `mkdir -p "<ARCH>/backup_mobile_e10e28c"` | Le répertoire est hors du dépôt |
| A-1 | `git archive --format=tar -o "<ARCH>/backup_mobile_e10e28c/backup.tar" e10e28c apps/Mobile_src_backup_20261031_1901` | Code de sortie 0 |
| A-2 | `sha256sum "<ARCH>/backup_mobile_e10e28c/backup.tar" > "<ARCH>/backup_mobile_e10e28c/backup.tar.sha256"` | Empreinte de l'archive consignée |
| A-3 (option) | `cp -a apps/Mobile/Mobile_src_backup_20261031_1901 "<ARCH>/backup_mobile_e10e28c/copie_disque"` | 279 fichiers |
| A-4 | Copier le manifeste `MANIFESTE_BACKUP_e10e28c.tsv` et son empreinte (`9959956d…`) dans `<ARCH>` | — |
| V-1 | Extraire dans un répertoire temporaire **vide, hors dépôt** : `tar -xf backup.tar -C <TMP>` | 279 fichiers |
| V-2 | Pour chaque fichier extrait, `sha256sum` comparé à la colonne « SHA-256 du contenu historique » du manifeste | **279/279 identiques**, sinon arrêt |
| V-3 | Option A-3 : `sha256sum` de chaque fichier après conversion CRLF→LF, comparé au manifeste | 279/279 |
| V-4 | Revérifier `sha256sum -c backup.tar.sha256` depuis un autre poste ou une autre session | `OK` |
| V-5 | Procès-verbal : emplacement, empreintes, date, nom de l'exécutant et du vérificateur | Double contrôle |

L'archivage n'écrit rien dans le dépôt et n'exige aucun commit.

---

## 8. Procédure de retrait local réversible (DEC-2, NON exécutée)

**Principe.** Rien n'est supprimé définitivement à ce stade. Le dossier non suivi est **déplacé en quarantaine hors du dépôt**. Le chemin suivi reste dans son état actuel (supprimé, **non indexé, non commité**), donc restaurable par Git à tout moment. Le commit est une étape **séparée**, soumise à une autorisation distincte.

| Étape | Commande proposée (PowerShell) | Réversibilité |
|---|---|---|
| R-0 Pré-requis | Archive externe vérifiée (§7, V-1 à V-5) | — |
| R-1 Pré-contrôles | `(Get-ChildItem -Recurse -File "apps/Mobile/Mobile_src_backup_20261031_1901").Count` → 279 ; `git ls-files -d \| Measure-Object -Line` → 279 ; `git diff --cached --name-only` → vide | Lecture |
| R-2 Quarantaine | `New-Item -ItemType Directory -Force "<QUARANTAINE_HORS_DEPOT>"` puis `Move-Item -LiteralPath "apps/Mobile/Mobile_src_backup_20261031_1901" -Destination "<QUARANTAINE_HORS_DEPOT>/Mobile_src_backup_20261031_1901"` | Retour : `Move-Item` en sens inverse |
| R-3 Contrôle de la quarantaine | Recompter les 279 fichiers et comparer leurs SHA-256 (après CRLF→LF) au manifeste | Lecture |
| R-4 État Git | `git status --porcelain=v1` : plus de ligne `?? apps/Mobile/Mobile_src_backup…` ; les 279 lignes ` D apps/Mobile_src_backup_20261031_1901/…` restent | Lecture |
| R-5 Contrôle de types | `npx tsc --noEmit -p apps/Mobile` : **0 erreur attendue** (preuve directe du §5.4) ; puis les tests Mobile | Lecture |
| R-6 (autorisation distincte) | `git add -A -- apps/Mobile_src_backup_20261031_1901` puis `git commit -m "chore(mobile): retrait du backup Mobile_src_backup_20261031_1901 (dépassé ; archivé hors dépôt ; récupérable via e10e28c)"` | Retour : `git revert <commit>` |
| R-7 (autorisation distincte, après acceptation) | Suppression de la quarantaine | **Irréversible** localement : l'archive (§7) et `e10e28c` restent |

**Retour arrière complet (avant R-6) :**

```powershell
Move-Item -LiteralPath "<QUARANTAINE_HORS_DEPOT>/Mobile_src_backup_20261031_1901" -Destination "apps/Mobile/Mobile_src_backup_20261031_1901"
# ou, pour reconstituer l'emplacement suivi d'origine depuis Git :
git restore --source=HEAD --worktree -- apps/Mobile_src_backup_20261031_1901
```

---

## 9. Opérations NON exécutées

| Opération | Statut |
|---|---|
| Suppression, déplacement, restauration ou écrasement d'un fichier du backup ou du dépôt | **Non exécuté** ; le backup est resté dans `apps/Mobile/Mobile_src_backup_20261031_1901/` (279 fichiers) |
| Intégration d'un fichier du backup | **Non exécuté** |
| Archivage externe (§7), y compris `git archive`, `tar`, ZIP ou copie | **Non exécuté** |
| Mise en quarantaine ou retrait (§8) | **Non exécuté** |
| `git add`, `git commit`, `git push`, `git fetch`, `git pull`, `merge`, `rebase`, `restore` | **Non exécuté** |
| Modification de fichiers actifs, de configurations ou de tests | **Non exécuté** |
| ACADEMIA, Marketplace, Supabase, Render, EAS, CA7 | **Non touchés** |
| Modification de `gerenere.md` ou d'un autre document existant | **Non exécuté** |

**Commandes effectivement lancées, toutes en lecture :** `git status`, `git ls-files`, `git rev-parse`, `git log`, `git cat-file`, `git hash-object`, `git diff --quiet`, `git diff-tree`, `git check-attr`, `git config --get`, `grep`, `find`, `od`, `tr`, `sha256sum`, `npx tsc --noEmit` et `npx tsc --listFilesOnly`. Ces deux dernières n'écrivent rien. Fichiers écrits **hors du dépôt** (scratchpad) : `manifeste.sh`, `manifeste.tsv`, `MANIFESTE_BACKUP_e10e28c.tsv`, `tsconfig.sans-backup.json`, sorties `tsc`. **Seule écriture dans le dépôt** : le présent document.

## 10. État Git

| Élément | Avant | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Indexés | 0 | 0 |
| Suivis supprimés (`apps/Mobile_src_backup_20261031_1901/`) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 12 : 10 documents `docs/` + `gerenere.md` + `apps/Mobile/Mobile_src_backup_20261031_1901/` | 13 : les mêmes + `docs/CONTROLE_FINAL_BACKUP_MOBILE_AVANT_DEC2.md` |
| `gerenere.md` (SHA-256) | `ead0fb5c…` | `ead0fb5c…` |
