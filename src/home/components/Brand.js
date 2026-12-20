import logo from "../../assets/logo.png";

export default function Brand({ compact }) {
  return (
    <div className="nk-brand">
      <img src={logo} alt={compact ? "Nikita Containers" : ""} />
      {!compact && <span>Nikita Containers</span>}
    </div>
  );
}
