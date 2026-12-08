# PawPal REST API Documentation

**Base URL:** `http://localhost:5000/api`  
**Authentication:** Session-based via HTTP-only cookie (`pawpal.sid`).  
**Content-Type:** `application/json` (or `multipart/form-data` for file uploads).

---

## 🔒 Session & Security Notes
* Authenticated requests must include credentials:
  * In React/Fetch: `{ credentials: 'include' }`
  * In Axios: `{ withCredentials: true }`
  * In Postman: Ensure cookie storage is enabled.
* Passwords are securely hashed with `bcrypt`.
* Input payloads are validated using `zod`.
* A **new session id** is issued on every successful login/registration (session-fixation protection); the cookie name and flags are unchanged.
* Authentication backend is selected by `AUTH_PROVIDER` (`local` = bcrypt in PostgreSQL, `supabase` = Supabase Auth). Request/response formats are identical in both modes. In `supabase` mode the auth endpoints can additionally return:
  * `503` `{ "error": "Authentication service is temporarily unavailable. Please try again shortly." }` when Supabase Auth is unreachable (fails closed).
  * `429` `{ "error": "Too many login attempts. Please wait a moment and try again." }` when Supabase rate-limits sign-ins.
* See [SUPABASE.md](SUPABASE.md) for the Supabase setup, switch-over and rollback guide.

---

## 1. Authentication Endpoints

### 1.1 Register User
* **Method:** `POST`
* **Endpoint:** `/auth/register`
* **Access:** Public
* **Request Body:**
```json
{
  "name": "Jane Doe",
  "email": "jane@pawpal.com",
  "password": "Password123!",
  "phone": "01700000003",
  "area": "Gulshan, Dhaka"
}
```
* **Success Response (201 Created):**
```json
{
  "message": "Registration successful",
  "user": {
    "id": "c1f7b7f4-...",
    "name": "Jane Doe",
    "email": "jane@pawpal.com",
    "role": "USER",
    "phone": "01700000003",
    "area": "Gulshan, Dhaka"
  }
}
```

### 1.2 Log In
* **Method:** `POST`
* **Endpoint:** `/auth/login`
* **Access:** Public
* **Request Body:**
```json
{
  "email": "demo@pawpal.com",
  "password": "Password123!"
}
```
* **Success Response (200 OK):**
```json
{
  "message": "Login successful",
  "user": {
    "id": "3050c9e7-...",
    "name": "Demo User",
    "email": "demo@pawpal.com",
    "role": "USER",
    "phone": "01700000001",
    "area": "Dhanmondi, Dhaka"
  }
}
```

### 1.3 Log Out
* **Method:** `POST`
* **Endpoint:** `/auth/logout`
* **Access:** Authenticated
* **Success Response (200 OK):**
```json
{
  "message": "Logged out successfully."
}
```

### 1.4 Get Current Session User
* **Method:** `GET`
* **Endpoint:** `/auth/me`
* **Access:** Public (Returns `user: null` if not logged in)
* **Success Response (200 OK):**
```json
{
  "user": {
    "id": "3050c9e7-...",
    "name": "Demo User",
    "email": "demo@pawpal.com",
    "phone": "01700000001",
    "area": "Dhanmondi, Dhaka",
    "role": "USER",
    "created_at": "2026-11-09T05:25:44.815Z"
  }
}
```

---

## 2. User & Profile Endpoints

### 2.1 Get Profile
* **Method:** `GET`
* **Endpoint:** `/users/me`
* **Access:** Authenticated (`requireAuth`)
* **Success Response (200 OK):**
```json
{
  "profile": {
    "id": "3050c9e7-...",
    "name": "Demo User",
    "email": "demo@pawpal.com",
    "phone": "01700000001",
    "area": "Dhanmondi, Dhaka",
    "role": "USER",
    "created_at": "2026-11-09T...",
    "updated_at": "2026-11-09T..."
  }
}
```

### 2.2 Update Profile
* **Method:** `PATCH`
* **Endpoint:** `/users/me`
* **Access:** Authenticated (`requireAuth`)
* **Request Body:**
```json
{
  "name": "Demo User Updated",
  "phone": "01799999999",
  "area": "Banani, Dhaka"
}
```
* **Success Response (200 OK):**
```json
{
  "message": "Profile updated successfully",
  "user": { ... }
}
```

### 2.3 Change Password
* **Method:** `PATCH`
* **Endpoint:** `/users/me/password`
* **Access:** Authenticated (`requireAuth`)
* **Request Body:**
```json
{
  "currentPassword": "Password123!",
  "newPassword": "NewPassword456!"
}
```
* **Success Response (200 OK):**
```json
{
  "message": "Password updated successfully."
}
```

---

## 3. Rescue Reports Endpoints

### 3.1 List All Reports
* **Method:** `GET`
* **Endpoint:** `/reports`
* **Access:** Public
* **Success Response (200 OK):**
```json
{
  "reports": [
    {
      "id": "7d634137-...",
      "reporter_id": "3050c9e7-...",
      "reporter_name": "Demo User",
      "report_type": "Injured",
      "animal_type": "Cat",
      "image_url": "/uploads/img-1700000.jpg",
      "location": "Road 8A, Dhanmondi, Dhaka",
      "description": "Found a young stray cat with an injured front leg...",
      "animal_condition": "Limping and unable to walk properly",
      "contact_information": "01700000001",
      "urgency": "Critical",
      "status": "Active",
      "verification_status": "Verified",
      "created_at": "2026-11-09T...",
      "updated_at": "2026-11-09T..."
    }
  ]
}
```

### 3.2 Get Single Report Detail
* **Method:** `GET`
* **Endpoint:** `/reports/:id`
* **Access:** Public
* **Success Response (200 OK):**
```json
{
  "report": {
    "id": "7d634137-...",
    "reporter_name": "Demo User",
    "reporter_email": "demo@pawpal.com",
    "report_type": "Injured",
    "animal_type": "Cat",
    "location": "Road 8A, Dhanmondi, Dhaka",
    "description": "...",
    "urgency": "Critical",
    "status": "Active",
    "verification_status": "Verified"
  }
}
```

### 3.3 Create Rescue Report
* **Method:** `POST`
* **Endpoint:** `/reports`
* **Access:** Authenticated (`requireAuth`)
* **Request Body:**
```json
{
  "report_type": "Injured",
  "animal_type": "Dog",
  "urgency": "Urgent",
  "location": "Mirpur 10 roundabout, Dhaka",
  "description": "Puppy stranded near intersection.",
  "animal_condition": "Scared, cold, shivering",
  "contact_information": "01700000001",
  "image_url": "/uploads/img-1700000.jpg"
}
```
* **Success Response (201 Created):**
```json
{
  "message": "Rescue report created successfully",
  "report": { ... }
}
```

---

## 4. File Upload Endpoint

### 4.1 Upload Image
* **Method:** `POST`
* **Endpoint:** `/upload`
* **Access:** Authenticated (`requireAuth`)
* **Content-Type:** `multipart/form-data`
* **Field Name:** `image` (JPEG, PNG, WEBP, GIF; max 5MB)
* **Validation:** the file's **actual content** must be a JPEG, PNG, WEBP or GIF image (checked from its bytes; the browser-supplied name and MIME type are not trusted). The stored file extension always matches the detected format (e.g. a PNG named `photo.jpg` is stored as `.png`).
* **Success Response (201 Created):**
```json
{
  "message": "Image uploaded successfully",
  "imageUrl": "/uploads/img-1731131796-a1b2c3.jpg",
  "filename": "img-1731131796-a1b2c3.jpg"
}
```
* **`imageUrl` format depends on `STORAGE_DRIVER`** (use it as-is, e.g. as an `<img src>`):
  * `local` (default): `/uploads/<filename>`, served from `backend/uploads` (image files only, with `X-Content-Type-Options: nosniff` and a sandboxing CSP).
  * `supabase`: `/api/images/<uploader-user-id>/<filename>`, served from the private Supabase bucket via [12.1](#121-view-stored-image).
* **Error Responses:**
  * `400` `{ "error": "Only JPEG, PNG, WEBP, and GIF images are allowed." }` (wrong type or content is not a real image)
  * `400` `{ "error": "File size exceeds maximum allowed limit of 5MB." }`
  * `401` when not logged in

---

## 5. System Health Check
* **Method:** `GET`
* **Endpoint:** `/health`
* **Access:** Public
* **Success Response (200 OK):**
```json
{
  "status": "ok",
  "timestamp": "2026-11-09T05:25:44.815Z"
}
```

---

## 6. Phase 2: Rescue Management & Progress Timeline

### 6.1 List Reports (with Search, Filters & Urgency Priority)
* **Method:** `GET`
* **Endpoint:** `/reports`
* **Access:** Public
* **Query Parameters:**
  * `search`: Keyword string (searches location, description, condition, animal type)
  * `area`: Location / neighborhood substring
  * `animal_type`: Animal category (`Cat`, `Dog`, `Bird`, `Other`)
  * `report_type`: Report category (`Injured`, `Abandoned`, `Stray`, `Lost`, `Found`)
  * `urgency`: Priority filter (`Critical`, `Urgent`, `Normal`)
  * `status`: State filter (`Active`, `In Progress`, `Resolved`)
  * `sort`: `emergency` (default, sorts Critical > Urgent > Normal, then newest) or `newest`
* **Success Response (200 OK):**
```json
{
  "reports": [
    {
      "id": "7d634137-...",
      "reporter_id": "3050c9e7-...",
      "reporter_name": "Demo User",
      "report_type": "Injured",
      "animal_type": "Cat",
      "image_url": "/uploads/img-1700000.jpg",
      "location": "Road 8A, Dhanmondi, Dhaka",
      "description": "Found a young stray cat with an injured front leg...",
      "animal_condition": "Limping and unable to walk properly",
      "contact_information": "01700000001",
      "urgency": "Critical",
      "status": "Active",
      "verification_status": "Verified",
      "offers_count": 2,
      "updates_count": 3,
      "created_at": "2026-11-09T...",
      "updated_at": "2026-11-09T..."
    }
  ]
}
```

### 6.2 Update Rescue Case Status
* **Method:** `PATCH`
* **Endpoint:** `/reports/:id/status`
* **Access:** Authenticated (`requireAuth` — reporter or admin)
* **Request Body:**
```json
{
  "status": "In Progress"
}
```
* **Success Response (200 OK):**
```json
{
  "message": "Rescue status updated to In Progress",
  "report": { ... }
}
```

### 6.3 Edit Rescue Report
* **Method:** `PATCH`
* **Endpoint:** `/reports/:id`
* **Access:** Authenticated (`requireAuth` — reporter or admin)
* **Request Body:** Any subset of `report_type`, `animal_type`, `location`, `description`, `animal_condition`, `contact_information`, `urgency`, `image_url`
* **Success Response (200 OK):**
```json
{
  "message": "Rescue report updated successfully",
  "report": { ... }
}
```

### 6.4 Add Progress Timeline Update
* **Method:** `POST`
* **Endpoint:** `/reports/:id/updates`
* **Access:** Authenticated (`requireAuth` — reporter or admin)
* **Request Body:**
```json
{
  "event_type": "Taken to Veterinarian",
  "description": "Transported safely to Central Vet Hospital for surgery."
}
```
* **Success Response (201 Created):**
```json
{
  "message": "Rescue progress update added successfully",
  "update": {
    "id": "e81d77a2-...",
    "report_id": "7d634137-...",
    "author_id": "3050c9e7-...",
    "author_name": "Demo User",
    "event_type": "Taken to Veterinarian",
    "description": "Transported safely to Central Vet Hospital for surgery.",
    "created_at": "2026-11-23T..."
  }
}
```

### 6.5 Get Chronological Timeline Updates
* **Method:** `GET`
* **Endpoint:** `/reports/:id/updates`
* **Access:** Public
* **Success Response (200 OK):**
```json
{
  "updates": [
    {
      "id": "11111111-...",
      "event_type": "Reported",
      "description": "Rescue report submitted to PawPal.",
      "author_name": "Demo User",
      "created_at": "2026-11-23T..."
    }
  ]
}
```

---

## 7. Phase 2: Volunteer Coordination & Dashboard

### 7.1 Submit Assistance Offer
* **Method:** `POST`
* **Endpoint:** `/reports/:id/offers`
* **Access:** Authenticated (`requireAuth` — non-reporter)
* **Request Body:**
```json
{
  "help_type": "Transportation",
  "message": "I have an SUV with a crate and can transport the animal to any vet clinic in Dhanmondi."
}
```
* **Validation Rules:**
  * `help_type` must be one of: `Rescue`, `Transportation`, `Temporary Shelter`, `Veterinary Help`, `Financial Help`.
  * Cannot volunteer on your own report.
  * Cannot submit assistance offers for `Resolved` rescue cases.
* **Success Response (201 Created):**
```json
{
  "message": "Assistance offer submitted successfully",
  "offer": {
    "id": "f29b47e1-...",
    "report_id": "7d634137-...",
    "volunteer_id": "c1f7b7f4-...",
    "help_type": "Transportation",
    "message": "I have an SUV...",
    "status": "Pending",
    "created_at": "2026-11-23T..."
  }
}
```

### 7.2 Get Received Assistance Offers (Confidential)
* **Method:** `GET`
* **Endpoint:** `/reports/:id/offers`
* **Access:** Authenticated (`requireAuth` — report author or admin only)
* **Security Note:** Non-owners receive `403 Forbidden` to protect volunteer personal contact details.
* **Success Response (200 OK):**
```json
{
  "offers": [
    {
      "id": "f29b47e1-...",
      "volunteer_id": "c1f7b7f4-...",
      "volunteer_name": "Jane Volunteer",
      "volunteer_email": "jane@pawpal.com",
      "volunteer_phone": "01700000003",
      "volunteer_area": "Gulshan, Dhaka",
      "help_type": "Transportation",
      "message": "I have an SUV...",
      "status": "Pending",
      "created_at": "2026-11-23T..."
    }
  ]
}
```

### 7.3 Update Assistance Offer Status
* **Method:** `PATCH`
* **Endpoint:** `/reports/:id/offers/:offerId/status`
* **Access:** Authenticated (`requireAuth` — report author or admin)
* **Request Body:**
```json
{
  "status": "Accepted"
}
```
* **Success Response (200 OK):**
```json
{
  "message": "Offer status updated to Accepted",
  "offer": { ... }
}
```

### 7.4 Get User's Own Submitted Reports
* **Method:** `GET`
* **Endpoint:** `/users/me/reports`
* **Access:** Authenticated (`requireAuth`)
* **Success Response (200 OK):**
```json
{
  "reports": [
    {
      "id": "7d634137-...",
      "animal_type": "Cat",
      "report_type": "Injured",
      "location": "Road 8A, Dhanmondi, Dhaka",
      "urgency": "Critical",
      "status": "Active",
      "offers_count": 2,
      "updates_count": 3,
      "created_at": "2026-11-09T..."
    }
  ]
}
```

### 7.5 Get User's Own Volunteering Activity
* **Method:** `GET`
* **Endpoint:** `/users/me/offers`
* **Access:** Authenticated (`requireAuth`)
* **Success Response (200 OK):**
```json
{
  "offers": [
    {
      "id": "f29b47e1-...",
      "report_id": "7d634137-...",
      "help_type": "Transportation",
      "message": "I have an SUV...",
      "offer_status": "Accepted",
      "animal_type": "Cat",
      "report_type": "Injured",
      "location": "Road 8A, Dhanmondi, Dhaka",
      "urgency": "Critical",
      "report_status": "In Progress",
      "reporter_name": "Demo User",
      "reporter_phone": "01700000001",
      "created_at": "2026-11-23T..."
    }
  ]
}
```

---

## 8. Phase 3: Pet Management Endpoints

### 8.1 List User's Pets
* **Method:** `GET`
* **Endpoint:** `/pets`
* **Access:** Authenticated (`requireAuth`)
* **Success Response (200 OK):**
```json
{
  "pets": [
    {
      "id": "b1a2c3d4-...",
      "owner_id": "3050c9e7-...",
      "name": "Milo",
      "animal_type": "Cat",
      "breed": "Domestic Shorthair",
      "date_of_birth": "2024-11-20T00:00:00.000Z",
      "gender": "Male",
      "image_url": "/uploads/milo.jpg",
      "additional_information": "Friendly ginger tabby.",
      "health_records_count": 3,
      "created_at": "2026-11-29T..."
    }
  ]
}
```

### 8.2 Register New Pet Profile
* **Method:** `POST`
* **Endpoint:** `/pets`
* **Access:** Authenticated (`requireAuth`)
* **Request Body:**
```json
{
  "name": "Simba",
  "animal_type": "Cat",
  "breed": "Persian Mix",
  "date_of_birth": "2024-05-10",
  "gender": "Male",
  "image_url": "/uploads/simba.jpg",
  "additional_information": "Indoor cat."
}
```
* **Success Response (201 Created):**
```json
{
  "message": "Pet profile created successfully",
  "pet": { ... }
}
```

### 8.3 Get Single Pet Details
* **Method:** `GET`
* **Endpoint:** `/pets/:id`
* **Access:** Authenticated (`requireAuth` — pet owner or admin only)
* **Security Note:** Non-owners receive `403 Forbidden` (`Access forbidden. You do not own this pet profile.`).
* **Success Response (200 OK):**
```json
{
  "pet": {
    "id": "b1a2c3d4-...",
    "owner_id": "3050c9e7-...",
    "owner_name": "Demo User",
    "owner_email": "demo@pawpal.com",
    "name": "Milo",
    "animal_type": "Cat",
    "breed": "Domestic Shorthair",
    "date_of_birth": "2024-11-20T00:00:00.000Z",
    "gender": "Male",
    "image_url": "",
    "additional_information": "Friendly ginger tabby."
  }
}
```

### 8.4 Update Pet Profile
* **Method:** `PATCH`
* **Endpoint:** `/pets/:id`
* **Access:** Authenticated (`requireAuth` — pet owner or admin)
* **Request Body:** Any subset of `name`, `animal_type`, `breed`, `date_of_birth`, `gender`, `image_url`, `additional_information`
* **Success Response (200 OK):**
```json
{
  "message": "Pet profile updated successfully",
  "pet": { ... }
}
```

### 8.5 Delete Pet Profile
* **Method:** `DELETE`
* **Endpoint:** `/pets/:id`
* **Access:** Authenticated (`requireAuth` — pet owner or admin)
* **Cascade Behavior:** Associated records in `pet_health_records` are automatically deleted via `ON DELETE CASCADE`.
* **Success Response (200 OK):**
```json
{
  "message": "Pet profile deleted successfully"
}
```

---

## 9. Phase 3: Pet Health Records Endpoints

### 9.1 List Pet Health Records
* **Method:** `GET`
* **Endpoint:** `/pets/:id/health-records`
* **Access:** Authenticated (`requireAuth` — pet owner or admin only)
* **Security Note:** Non-owners receive `403 Forbidden`.
* **Success Response (200 OK):**
```json
{
  "records": [
    {
      "id": "f5e4d3c2-...",
      "pet_id": "b1a2c3d4-...",
      "record_category": "Vaccination",
      "item_name": "Rabies Booster Vaccine",
      "administered_date": "2025-11-20T00:00:00.000Z",
      "next_due_date": "2026-11-20T00:00:00.000Z",
      "notes": "Annual booster administered at Central Vet Clinic.",
      "created_at": "2026-11-29T..."
    }
  ]
}
```

### 9.2 Add New Health Record
* **Method:** `POST`
* **Endpoint:** `/pets/:id/health-records`
* **Access:** Authenticated (`requireAuth` — pet owner or admin only)
* **Request Body:**
```json
{
  "record_category": "Vaccination",
  "item_name": "Feline Tricat Core Vaccine",
  "administered_date": "2025-11-25",
  "next_due_date": "2026-12-04",
  "notes": "Booster for FPV, FHV, and FCV."
}
```
* **Validation Rules:**
  * `record_category` must be one of: `Vaccination`, `Medication`, `Deworming`.
  * `item_name` and `administered_date` are required.
* **Success Response (201 Created):**
```json
{
  "message": "Health record added successfully",
  "record": { ... }
}
```

### 9.3 Update Health Record
* **Method:** `PATCH`
* **Endpoint:** `/pets/:id/health-records/:recordId`
* **Access:** Authenticated (`requireAuth` — pet owner or admin only)
* **Request Body:** Any subset of `record_category`, `item_name`, `administered_date`, `next_due_date`, `notes`
* **Success Response (200 OK):**
```json
{
  "message": "Health record updated successfully",
  "record": { ... }
}
```

### 9.4 Delete Health Record
* **Method:** `DELETE`
* **Endpoint:** `/pets/:id/health-records/:recordId`
* **Access:** Authenticated (`requireAuth` — pet owner or admin only)
* **Success Response (200 OK):**
```json
{
  "message": "Health record deleted successfully"
}
```

---

## 10. Phase 3: Automated Health Reminders Engine

### 10.1 Get Active Due Date Reminders
* **Method:** `GET`
* **Endpoint:** `/reminders`
* **Access:** Authenticated (`requireAuth`)
* **Classification Rules:**
  * **Overdue:** `next_due_date < CURRENT_DATE`
  * **Due Today:** `next_due_date == CURRENT_DATE`
  * **Upcoming:** `0 < next_due_date - CURRENT_DATE <= 7` days
* **Success Response (200 OK):**
```json
{
  "reminders": [
    {
      "id": "...",
      "pet_id": "...",
      "pet_name": "Milo",
      "animal_type": "Cat",
      "record_category": "Vaccination",
      "item_name": "Rabies Booster Vaccine",
      "administered_date": "2025-11-19",
      "next_due_date": "2026-11-19",
      "days_until_due": -11,
      "reminder_status": "Overdue"
    }
  ],
  "overdue": [ ... ],
  "dueToday": [ ... ],
  "upcoming": [ ... ],
  "summary": {
    "overdueCount": 2,
    "dueTodayCount": 1,
    "upcomingCount": 1,
    "totalActive": 4
  }
}
```

---

## 11. Phase 3: Veterinary Clinic Directory

### 11.1 Search & Filter Clinics
* **Method:** `GET`
* **Endpoint:** `/clinics`
* **Access:** Public
* **Query Parameters:**
  * `search`: Keyword string (matches name, address, services, area)
  * `area`: Substring filter for Dhaka neighborhoods (e.g., `Dhanmondi`, `Gulshan`, `Uttara`)
  * `emergency`: Boolean filter (`true` to show only 24/7 emergency facilities)
* **Success Response (200 OK):**
```json
{
  "clinics": [
    {
      "id": "a9b8c7d6-...",
      "name": "Central Veterinary Hospital",
      "address": "48 Kazi Nazrul Islam Avenue, Mohakhali, Dhaka",
      "area": "Mohakhali",
      "phone": "01711000001",
      "opening_hours": "24/7 (Always Open)",
      "services": "Emergency Trauma, General Surgery, Diagnostics, Inpatient Care, Vaccinations",
      "emergency_available": true,
      "approximate_cost": "৳200 - ৳500",
      "created_at": "2026-11-29T..."
    }
  ]
}
```

### 11.2 Get Single Clinic Details
* **Method:** `GET`
* **Endpoint:** `/clinics/:id`
* **Access:** Public
* **Success Response (200 OK):**
```json
{
  "clinic": {
    "id": "a9b8c7d6-...",
    "name": "Central Veterinary Hospital",
    "address": "48 Kazi Nazrul Islam Avenue, Mohakhali, Dhaka",
    "area": "Mohakhali",
    "phone": "01711000001",
    "opening_hours": "24/7 (Always Open)",
    "services": "Emergency Trauma, General Surgery, Diagnostics, Inpatient Care, Vaccinations",
    "emergency_available": true,
    "approximate_cost": "৳200 - ৳500"
  }
}
```

---

## 12. Protected Image Storage (Supabase Storage)

### 12.1 View Stored Image
* **Method:** `GET`
* **Endpoint:** `/images/:owner/:file` (the full path is exactly the `imageUrl` returned by `/upload`)
* **Access:** Depends on where the image is used:

| Image | Who can view |
|---|---|
| Rescue report image | Everyone, including logged-out visitors (reports are public), when uploaded by the report's reporter or an admin |
| Pet image | The pet's owner and admins |
| Uploaded but not yet used | The uploader and admins |
| `legacy/...` (old uploads no record referenced) | Admins only |

* **Success Response:** `302 Found` redirecting to a signed Supabase Storage URL that expires after **5 minutes** (`Cache-Control: private`). Browsers follow this automatically for `<img src>`.
* **Error Responses:** `401` (not logged in, not public), `403` (logged in, no permission), `404` (invalid key or image does not exist).
* **Notes:** The bucket is private; images are never served from a public URL. Works whenever Supabase is configured, regardless of `STORAGE_DRIVER`, so images uploaded in `supabase` mode stay viewable after switching back to `local`.
