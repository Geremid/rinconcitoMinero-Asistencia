import { describe, expect, it } from "vitest";
import { calcularCreditos } from "@/lib/domain/tolerancia";

describe("créditos de tolerancia", () => {
  it("una tardanza de 3 min usa 3 min y 1 tardanza", () => {
    const c = calcularCreditos("2027-01", [0, 3, 0]);
    expect(c).toMatchObject({ minutosUsados: 3, tardanzas: 1, perdidos: false, multa: 0 });
  });
  it("ejemplo 1: 13 min en un día → pierde y paga 3 min", () => {
    expect(calcularCreditos("2027-01", [13])).toMatchObject({ perdidos: true, minutosMulta: 3, multa: 6 });
  });
  it("ejemplo 2: 4 y 5 min → pierde sin multa; la siguiente se cobra completa", () => {
    expect(calcularCreditos("2027-01", [4, 5])).toMatchObject({ perdidos: true, minutosUsados: 9, minutosMulta: 0 });
    expect(calcularCreditos("2027-01", [4, 5, 2])).toMatchObject({ tardanzas: 3, minutosMulta: 2, multa: 4 });
  });
  it("4 y 8 min → cobra el exceso sobre 10", () => {
    expect(calcularCreditos("2027-01", [4, 8])).toMatchObject({ perdidos: true, minutosMulta: 2 });
  });
  it("exactamente 10 min agota la tolerancia", () => {
    expect(calcularCreditos("2027-01", [10, 1])).toMatchObject({ perdidos: true, minutosMulta: 1 });
  });
  it("antes de enero 2027 no está vigente", () => {
    expect(calcularCreditos("2026-12", [20]).vigente).toBe(false);
  });
});
