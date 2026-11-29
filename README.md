# Kel8-CloudComputing-KodePromo
# Webhook GitHub berhasil diuji untuk integrasi Jenkins.

## Frontend

The React/Vite admin dashboard lives in `frontend/` and uses the existing FastAPI
service. Start the backend on port `8000`, then run:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The API base URL defaults to
`http://localhost:8000` and can be overridden with `VITE_API_BASE_URL` in
`frontend/.env`.

The backend currently exposes campaign and voucher CRUD, voucher validation and
redemption, and a health check. It does not expose redemption history, so the
dashboard intentionally does not display an estimated redemption count.