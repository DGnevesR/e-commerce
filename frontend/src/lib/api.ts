"use client";

/** Cliente da API (backend/). Erros viram mensagens em português prontas para mostrar. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Sem conexão com o servidor. Verifique a internet e tente de novo.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string }).error ?? (res.status >= 500 ? "O servidor da loja está fora do ar. Tente em instantes." : "Não foi possível concluir.");
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  body?: { sex: "feminino" | "masculino"; height: number; weight: number } | null;
}

export interface ApiOrder {
  number: string;
  status: string;
  createdAt: string;
  email: string;
  items: { productId: string; name: string; color: string; size: string; qty: number; price: number; image: string }[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  coupon: string | null;
  payment:
    | { method: "pix"; status: string; payload: string; expiresAt: string }
    | { method: "boleto"; status: string; line: string; dueDays: number }
    | { method: "cartao"; status: string; installments: number; brand: string; last4: string };
}
