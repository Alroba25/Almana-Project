# SmartMed QR — Demo Database Schema

The hospital presentation demo uses **3 MongoDB collections** managed via Mongoose.

---

## 1. `admins` (`src/models/Admin.js`)

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed (2–100 chars) |
| `email` | `String` | Required, lowercase, unique index `{ email: 1 }` |
| `passwordHash` | `String` | Required, Argon2id hash (`select: false`, stripped in `toJSON`) |
| `isActive` | `Boolean` | Default `true` |
| `tokenVersion` | `Number` | Default `0` (`select: false`, incremented on logout/deactivation) |
| `lastLoginAt` | `Date \| null` | Updated on successful login |
| `createdAt`, `updatedAt` | `Date` | Mongoose timestamps |

---

## 2. `medicines` (`src/models/Medicine.js`)

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed |
| `genericName` | `String` | Required, trimmed |
| `description` | `String` | Default `''` |
| `indications` | `String` | Default `''` |
| `warnings` | `String` | Default `''` |
| `sideEffects` | `String` | Default `''` |
| `usageInstructions` | `String` | Default `''` |
| `translations` | `Object` | Keys strictly `ar`, `en`, `ku`, `hi` — each holds `{ name, description, indications, warnings, sideEffects, usageInstructions }` |
| `audioFiles` | `Object` | Keys strictly `ar`, `en`, `ku`, `hi` — each holds an audio file URL or `null` |
| `qrCode` | `Object` | `{ token (unique indexed), url, generatedAt }` |
| `isActive` | `Boolean` | Default `true` (inactive medicines are hidden from public QR scans) |
| `createdAt`, `updatedAt` | `Date` | Mongoose timestamps |

**Indexes**:
- `{ "qrCode.token": 1 }` (`unique: true`)
- `{ isActive: 1, createdAt: -1 }`

---

## 3. `scanEvents` (`src/models/ScanEvent.js`)

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `medicineId` | `ObjectId` | Ref `Medicine`, required |
| `language` | `String` | Enum `['ar', 'en', 'ku', 'hi']`, default `'en'` |
| `scannedAt` | `Date` | UTC timestamp of the scan |
| `createdAt`, `updatedAt` | `Date` | Mongoose timestamps |

**Indexes**:
- `{ medicineId: 1, scannedAt: -1 }`
- `{ scannedAt: -1 }`
