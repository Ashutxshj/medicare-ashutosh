# MediCare entity relationship diagram

The diagram matches `database/schema.sql`. User credentials and role identity live in `users`; role details extend that row through `patients` or `doctors`.

```mermaid
erDiagram
    USERS ||--o| DOCTORS : profile
    USERS ||--o| PATIENTS : profile
    PATIENTS ||--o{ APPOINTMENTS : books
    DOCTORS ||--o{ APPOINTMENTS : sees
    APPOINTMENTS ||--o| PRESCRIPTIONS : produces
    DOCTORS ||--o{ PRESCRIPTIONS : writes
    PATIENTS ||--o{ PRESCRIPTIONS : receives
    PRESCRIPTIONS ||--o{ PRESCRIPTION_ITEMS : includes
    MEDICINES ||--o{ PRESCRIPTION_ITEMS : prescribed
    PATIENTS ||--o{ ORDERS : places
    PRESCRIPTIONS o|--o{ ORDERS : supports
    ORDERS ||--|{ ORDER_ITEMS : contains
    MEDICINES ||--o{ ORDER_ITEMS : ordered
    PATIENTS ||--o{ LAB_BOOKINGS : books
    LAB_TESTS ||--o{ LAB_BOOKINGS : selected
    DOCTORS o|--o{ LAB_BOOKINGS : orders
    DOCTORS ||--o{ REVIEWS : receives
    PATIENTS ||--o{ REVIEWS : writes
    APPOINTMENTS ||--o| REVIEWS : reviewed

    USERS {
      int id PK
      string email UK
      string role
      string password_hash
      boolean is_active
    }
    DOCTORS {
      int id PK
      int user_id FK
      string specialization
      numeric consultation_fee
      json timings
      boolean is_available
    }
    PATIENTS {
      int id PK
      int user_id FK
      int age
      string blood_group
    }
    APPOINTMENTS {
      int id PK
      int patient_id FK
      int doctor_id FK
      date appointment_date
      time slot_time
      string status
    }
    PRESCRIPTIONS {
      int id PK
      int appointment_id FK_UK
      int doctor_id FK
      int patient_id FK
    }
    MEDICINES {
      int id PK
      string name
      numeric price
      int stock
      date expiry_date
    }
    PRESCRIPTION_ITEMS {
      int id PK
      int prescription_id FK
      int medicine_id FK
      string dose
      string frequency
    }
    ORDERS {
      int id PK
      int patient_id FK
      int prescription_id FK
      numeric total_amount
      string status
    }
    ORDER_ITEMS {
      int id PK
      int order_id FK
      int medicine_id FK
      int qty
      numeric price
    }
    LAB_TESTS {
      int id PK
      string name UK
      numeric price
      int turnaround_hours
    }
    LAB_BOOKINGS {
      int id PK
      int patient_id FK
      int lab_test_id FK
      int ordered_by_doctor_id FK
      string status
    }
    REVIEWS {
      int id PK
      int doctor_id FK
      int patient_id FK
      int appointment_id FK_UK
      int rating
    }
```

Active appointment slots are protected by partial unique indexes on doctor/date/time and patient/date/time. A cancelled appointment releases its slot. Medicine stock cannot be negative, and a prescription is unique per appointment.
