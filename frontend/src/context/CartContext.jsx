import { createContext, useContext, useMemo, useState } from 'react';

const CartContext = createContext(null);
export function CartProvider({ children }) {
  const [cart, setCart] = useState({});
  const value = useMemo(() => ({ cart, setCart, clearCart: () => setCart({}) }), [cart]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export const useCart = () => useContext(CartContext);
