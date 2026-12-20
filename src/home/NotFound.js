import { Link } from "react-router-dom";
import { Button } from "@mui/material";

export default function NotFound() {
  return (
    <section style={{ padding: "12vh 20px", textAlign: "center" }}>
      <h1>Page unavailable</h1>
      <p>Check the address or choose a page from your dashboard.</p>
      <Button component={Link} to="/" variant="contained">
        Go to home
      </Button>
    </section>
  );
}
