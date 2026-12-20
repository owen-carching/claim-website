# Team Expense & Mileage Claims Microservice API Contract (`friday-v3`)

This service is a standalone Next.js + Neon PostgreSQL API that plugs directly into `friday-v3` via `.env` configuration—**no changes to friday-v3's existing Cloud Run/Laravel backend are required**.

---

## 1. Environment Configuration

### Claims Backend (`.env` / Vercel)
```env
DATABASE_URL="postgresql://..."
NEXT_PUBLIC_DEFAULT_KM_RATE=0.60
ALLOWED_ORIGINS="http://localhost:5173,https://your-friday-v3-domain.com"
FRIDAY_INTERNAL_API_KEY="your-shared-secret"
```

### `friday-v3` Frontend (`.env`)
```env
VITE_CLAIMS_API_URL="https://your-claims-service.vercel.app"
VITE_CLAIMS_API_KEY="your-shared-secret"
```

---

## 2. Authentication & 5-Tier RBAC Headers

Send these headers on every request from `friday-v3`:

| Header | Required | Description |
| --- | --- | --- |
| `x-friday-api-key` | Required when `FRIDAY_INTERNAL_API_KEY` is set | Matches `FRIDAY_INTERNAL_API_KEY` (`x-api-key` or `Authorization: Bearer` also accepted) |
| `x-user-email` | Recommended | Logged-in user's email from `friday-v3` |
| `x-user-name` | Recommended | Logged-in user's display name |
| `x-user-id` | Optional | Logged-in user's ID in `friday-v3` |
| `x-user-role-id` | Required for RBAC | `1` Founder, `2` Administrator, `3` Manager, `4` Contributor, `5` Guest |

### Role Matrix (`roleId <= minRole`)
| `roleId` | Role | Access |
| --- | --- | --- |
| `1` | Founder | Full access: view all, approve/reject (with reason), mark `Paid`, delete any claim, export CSV, manage categories |
| `2` | Administrator | Full access: view all, approve/reject (with reason), mark `Paid`, delete any claim, export CSV, manage categories |
| `3` | Manager | View all claims, export CSV, manage categories, edit own/team `Submitted` claims (cannot approve/reject/mark `Paid`) |
| `4` | Contributor | Own claims only: list/summary/view receipt, create, edit/delete while `Submitted`; other employees' bank details omitted |
| `5` | Guest | `403 Forbidden` on all endpoints |

---

## 3. Endpoints

### `GET /api/claims`
List claims with filtering (`roleId <= 4`). Contributors (`4`) see only their own claims and receive no other users' bank details.

- **Query params:**
  - `status`: `Submitted`, `Approved`, `Rejected`, `Paid` (or comma-separated)
  - `categoryId`: Category ID or code (e.g. `MILEAGE`)
  - `workerEmail` / `userId`: Manager+ (`roleId <= 3`) only
  - `search`: Matches title, notes, origin, destination, worker name/email, category name
- **Response (`200`):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "clx...",
        "claimReportId": "clx...",
        "category": "MILEAGE",
        "categoryId": "clx...",
        "categoryName": "Mileage",
        "title": "Client visit KLCC to Cyberjaya",
        "date": "2026-12-18",
        "originName": "KLCC",
        "destName": "Cyberjaya",
        "distanceKm": 35.2,
        "ratePerKm": 0.6,
        "isRoundTrip": false,
        "amount": 21.12,
        "notes": "Q4 site check",
        "status": "SUBMITTED",
        "statusLabel": "Submitted",
        "rejectionReason": null,
        "previousRejectionReason": null,
        "resubmitted": false,
        "reviewedBy": null,
        "reviewedAt": null,
        "userId": "clx...",
        "userName": "Ahmad Faiz",
        "userEmail": "ahmad.faiz@company.com.my",
        "userBankName": "Maybank",
        "userBankAccountNumber": "1140-8823-4910",
        "userBankAccountHolder": "Ahmad Faiz Bin Razak",
        "receiptUrl": "/api/claims/clx.../receipt",
        "attachments": [
          {
            "id": "clx...",
            "claimItemId": "clx...",
            "fileName": "receipt.png",
            "fileUrl": "/api/claims/clx.../receipt?attachmentId=clx...",
            "fileType": "image/png",
            "fileSize": 153420,
            "createdAt": "2026-12-18T00:00:00.000Z"
          }
        ],
        "createdAt": "2026-12-18T00:00:00.000Z",
        "updatedAt": "2026-12-18T00:00:00.000Z"
      }
    ],
    "kpis": { "...": "..." }
  }
  ```

### `GET /api/claims/summary`
Returns the KPI aggregates (`roleId <= 4`, scoped to own claims for Contributor `4`).

- **Optional query params:** `workerEmail`, `userId`, `status`, `categoryId`, `search`
- **Response (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "totalClaimed": 124.5,
      "pendingCount": 2,
      "approvedCount": 1,
      "totalMileage": 48.0,
      "paidCount": 1,
      "rejectedCount": 1,
      "totalSubmissions": 5
    }
  }
  ```

### `POST /api/claims`
Creates a new claim (`roleId <= 4`) in `SUBMITTED` status tied to the authenticated user (`x-user-email` / `x-user-name` / `x-user-role-id`).

- **Request JSON:**
  ```json
  {
    "categoryId": "clx...",
    "category": "MILEAGE",
    "title": "Client meeting at Mid Valley",
    "date": "2026-12-18",
    "originName": "KL Sentral",
    "destName": "Mid Valley Megamall",
    "distanceKm": 5.4,
    "ratePerKm": 0.6,
    "isRoundTrip": true,
    "amount": 3.24,
    "notes": "Parking & toll claim",
    "attachments": []
  }
  ```
- **Response (`201`):** `{ "success": true, "data": ClaimItem, "kpis": KpiSummary }`

### `PATCH /api/claims/:id`
Edits claim fields (`title`, `date`, `categoryId`, `originName`, `destName`, `distanceKm`, `ratePerKm`, `isRoundTrip`, `amount`, `notes`, `attachments`, `resubmit`).
- Allowed while status is `SUBMITTED` or `REJECTED` (only by owner or Manager+ `roleId <= 3`). `APPROVED` and `PAID` claims are locked from detail edits.
- When a `REJECTED` claim is edited (or `resubmit: true`), it automatically transitions back to `SUBMITTED`, moves `rejectionReason` into `previousRejectionReason`, clears `rejectionReason`, and sets `resubmitted: true`.
- **Response (`200`):** `{ "success": true, "data": ClaimItem, "kpis": KpiSummary }`

### `DELETE /api/claims/:id`
- Contributor (`4`) / Manager (`3`): can delete **only** their own claims while status is `SUBMITTED`.
- Administrator (`2`) / Founder (`1`): can delete any claim.
- **Response (`200`):** `{ "success": true, "message": "Claim deleted successfully", "kpis": KpiSummary }`

### `PATCH /api/claims/:id/status`
Strictly for Administrator (`2`) and Founder (`1`) (`roleId <= 2`). Records `reviewedBy` and `reviewedAt`.

- **Request JSON:**
  ```json
  {
    "status": "Rejected",
    "rejectionReason": "Missing itemized receipt"
  }
  ```
  `status` accepts `"Submitted"`, `"Approved"`, `"Rejected"`, `"Paid"` (case-insensitive). `rejectionReason` is **required** when `status` is `"Rejected"`.
- **Response (`200`):** `{ "success": true, "data": ClaimItem, "kpis": KpiSummary }`

### `GET /api/claims/settings` & `PATCH /api/claims/settings`
Global default mileage rate configuration (`defaultMileageRate`, default `0.65`).
- `GET` (`roleId <= 4`): returns `{ "success": true, "data": { "defaultMileageRate": 0.65 } }`.
- `PATCH` (strictly Founder `roleId === 1`): body `{ "defaultMileageRate": 0.65 }` (`> 0`), returns `{ "success": true, "data": { "defaultMileageRate": 0.65 } }`. Existing claims retain their own stored `ratePerKm`.

### `GET /api/claims/export`
Strictly for Manager+ (`roleId <= 3`). Supports the same query filters as `GET /api/claims` and returns `text/csv` (`Content-Disposition: attachment`).

### `GET /api/claims/:id/receipt`
Serves the receipt inline (`Content-Disposition: inline`) with CORS headers (`roleId <= 4`; Contributor `4` can view only their own).
- Optional query params:
  - `attachmentId`: specific attachment ID (defaults to first attachment)
  - `format=json`: returns `{ success: true, data: { id, fileName, fileType, fileSize, dataUrl } }` instead of binary

### `GET /api/claim-categories`
Lists active categories (`roleId <= 4`). Pass `?includeInactive=true` (Manager+ `roleId <= 3` only) to also retrieve deactivated categories.

### `POST /api/claim-categories`, `PATCH /api/claim-categories/:id`, `DELETE /api/claim-categories/:id`
Strictly for Manager+ (`roleId <= 3`).
- `POST` body: `{ "name": "Entertainment", "code": "ENTERTAINMENT", "description": "...", "isMileage": false, "sortOrder": 10 }`
- `PATCH` body: partial `{ name, description, isMileage, isActive, sortOrder }` (use `{ isActive: false }` / `{ isActive: true }` to disable/re-enable)
- `DELETE`: soft-deletes (`isActive = false`) by default so existing claims retain their historical `categoryName`. Pass `?permanent=true` to permanently delete the category row (`ClaimItem.categoryId` is set to `null`).

### `GET /api/users/bank-details` & `PATCH /api/users/bank-details`
View and update payout bank details (`roleId <= 4`).
- `GET`: returns the caller's saved bank details. Manager+ (`roleId <= 3`) may pass `?email=...` to fetch another employee's bank details.
- `PATCH` body: `{ "bankName": "Maybank", "bankAccountNumber": "1140-...", "bankAccountHolder": "...", "targetEmail"?: "...", "targetName"?: "..." }` (`targetEmail` for another employee requires Manager+ `roleId <= 3`).

### `POST /api/upload`
Uploads a supporting receipt (`JPG`, `PNG`, `PDF` up to 5 MB) as `multipart/form-data` with field `file`.
- **Response (`200`):** `{ "success": true, "file": { "id": "...", "fileName": "...", "fileUrl": "data:...", "fileType": "image/png", "fileSize": 153420 } }`
- Pass `[file]` in the `attachments` array of `POST /api/claims` or `PATCH /api/claims/:id`.

### `GET /api/geocode?q=...` & `POST /api/calculate-distance`
Malaysian address autocomplete and OSRM/Haversine driving distance calculation.
- `GET /api/geocode?q=Mid+Valley` returns an array of `{ place_id, display_name, lat, lon }`.
- `POST /api/calculate-distance` body `{ originLat, originLng, destLat, destLng, isRoundTrip, ratePerKm }` returns `{ success, distanceKm, oneWayDistanceKm, isRoundTrip, ratePerKm, totalAmount, durationMinutes }`.

---

## 4. `friday-v3` Axios Client Example

```ts
import axios from "axios";

export const claimsApi = axios.create({
  baseURL: import.meta.env.VITE_CLAIMS_API_URL,
  headers: {
    "x-friday-api-key": import.meta.env.VITE_CLAIMS_API_KEY,
  },
});

export function setClaimsUserHeaders(user: {
  id: string | number;
  email: string;
  name: string;
  roleId: 1 | 2 | 3 | 4 | 5;
}) {
  claimsApi.defaults.headers.common["x-user-id"] = String(user.id);
  claimsApi.defaults.headers.common["x-user-email"] = user.email;
  claimsApi.defaults.headers.common["x-user-name"] = user.name;
  claimsApi.defaults.headers.common["x-user-role-id"] = String(user.roleId);
}

// Fetch receipt securely with API key headers for lightbox preview (image or PDF)
export async function fetchReceiptObjectUrl(claimId: string, attachmentId?: string) {
  const res = await claimsApi.get(`/api/claims/${claimId}/receipt`, {
    params: attachmentId ? { attachmentId } : undefined,
    responseType: "blob",
  });
  return URL.createObjectURL(res.data);
}
```
