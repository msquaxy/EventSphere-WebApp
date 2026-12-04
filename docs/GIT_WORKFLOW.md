# Git Branching and Version-Control Evidence

## What this history represents

The Manual HitPay and QR check-in work was reconstructed into feature branches after the original edits were already present in the working tree. This records the branching and commits performed during reconstruction; it does not claim the features were originally developed on these branches.

The reconstruction started from `main` at `9301a080e30a774ba4b2e4b6f637193598b4862c`. `main` and `origin/main` were not rewritten or changed.

## Branch and integration record

1. Created `dev` from `main`, then created `feature/manual-hitpay` from `dev`.
2. Committed the web HitPay flow and its supporting fixes on `feature/manual-hitpay`.
3. Fast-forwarded `dev` to the Manual HitPay work, then created `feature/qr-checkin` from the updated `dev`.
4. Committed the Firestore-backed web QR check-in on `feature/qr-checkin`.
5. Added a Manual HitPay presentation fix, fast-forwarded `dev` to the QR feature, and merged `feature/manual-hitpay` into `dev`.
6. Fast-forwarded `feature/qr-checkin` to the integrated `dev` history.
7. Split the remaining profile/contact, organizer-social, Firebase-configuration, mobile-HitPay, manual-HitPay polish, and QR-cleanup edits into their own feature branches. Each branch was fast-forwarded into `dev`.
8. Restored the frontend environment example and updated the functions example with the current HitPay settings plus the legacy PayMongo webhook setting.

The resulting local graph can be inspected with:

```powershell
git log --graph --decorate --oneline --all
git branch -vv
```

## Commit evidence

| Branch or purpose | Commit | Summary | GitHub commit URL |
| --- | --- | --- | --- |
| Starting point (`main`) | `9301a080e30a774ba4b2e4b6f637193598b4862c` | Existing main history; unchanged | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/9301a080e30a774ba4b2e4b6f637193598b4862c) |
| `feature/manual-hitpay` | `ec930908a9d3f566119d41a73c41d175ea550204` | Add manual HitPay web checkout | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/ec930908a9d3f566119d41a73c41d175ea550204) |
| `feature/manual-hitpay` | `c6e0cb539787e83c6bd54f26b3087ad785fd4d0d` | Include the organizer order-subscription helper | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/c6e0cb539787e83c6bd54f26b3087ad785fd4d0d) |
| `feature/manual-hitpay` | `93e3327fd25e4a16022ebbbf9ed0ac08c57ef4b1` | Clarify manual payment status and instructions | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/93e3327fd25e4a16022ebbbf9ed0ac08c57ef4b1) |
| `feature/qr-checkin` | `50f672051ab1895b46b1789fb991f03e3a071a5a` | Move web QR check-in to Firestore | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/50f672051ab1895b46b1789fb991f03e3a071a5a) |
| `dev` integration | `7002d82b98e8713bf2fccd126b1029870271094f` | Integrate the feature branches | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/7002d82b98e8713bf2fccd126b1029870271094f) |
| `feature/profile-contact-fields` | `b393ad41ded717537d7f00580e71accae1f27ac5` | Capture separate names and phone numbers | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/b393ad41ded717537d7f00580e71accae1f27ac5) |
| `feature/organizer-social-links` | `bffe76ef7748cf3a6b1fe5c6caf8cefedf43de70` | Add organizer social links | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/bffe76ef7748cf3a6b1fe5c6caf8cefedf43de70) |
| `feature/firebase-config-guard` | `f762aa4c10144692f6f7bbb45b1aa4739c0a40d8` | Handle missing Firebase configuration safely | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/f762aa4c10144692f6f7bbb45b1aa4739c0a40d8) |
| `feature/mobile-hitpay-checkout` | `fc0de9c0000a996bd0bc12fd9a490ae620134212` | Update mobile checkout for HitPay | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/fc0de9c0000a996bd0bc12fd9a490ae620134212) |
| `feature/manual-hitpay-polish` | `f4412db0c9f0e858ce6398b7207f1f4b2a663ca0` | Warn when a paid event lacks a HitPay link | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/f4412db0c9f0e858ce6398b7207f1f4b2a663ca0) |
| `feature/qr-checkin-cleanup` | `45f8cda7c1c8965c8cfe4d577f1e0a74f54590cc` | Remove the obsolete callable check-in client | [View commit](https://github.com/msquaxy/EventSphere-WebApp/commit/45f8cda7c1c8965c8cfe4d577f1e0a74f54590cc) |

All listed feature branches and `dev` were pushed to `origin` on December 4, 2026. The GitHub commit URLs above should resolve. No pull requests have been opened; the work remains on the published branches.

To inspect an individual change locally:

```powershell
git show --stat ec930908a9d3f566119d41a73c41d175ea550204
git show --stat 50f672051ab1895b46b1789fb991f03e3a071a5a
git branch --contains 50f672051ab1895b46b1789fb991f03e3a071a5a
```

## Workflow for future work

Start each feature from the shared development branch. Keep each commit focused, run the relevant checks, and use a pull request targeting `dev`:

```powershell
git switch dev
git pull --ff-only origin dev
git switch -c feature/short-description
# Make and test the change.
git add path/to/related/files
git commit -m "feat: describe the change"
git push -u origin feature/short-description
```

Open a pull request from `feature/short-description` into `dev`. After it is merged, update the local development branch before starting another feature:

```powershell
git switch dev
git pull --ff-only origin dev
```
