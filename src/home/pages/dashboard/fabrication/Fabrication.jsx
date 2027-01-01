import OrderList from "../OrderList";
import Coming from "../work/Coming";

export default function Fabrication() {
  return (
    <OrderList title="Fabrication" editor="/edit_fabrication">
      <Coming title="Fabrication" />
    </OrderList>
  );
}
