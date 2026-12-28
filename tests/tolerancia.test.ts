import { describe, expect, it } from "vitest";
import { calcularCreditos } from "@/lib/domain/tolerancia";

describe("créditos de tolerancia (15 min / 3 tardanzas)", () => {
  it("una tardanza de 3 min usa 3 min y 1 tardanza", () => {
    expect(calcularCreditos("2027-01", [0, 3, 0])).toMatchObject({ minutosUsados: 3, tardanzas: 1, perdidos: false, multa: 0 });
  });
  it("ejemplo 1: 20 min en un día → pierde y paga 5 min (S/ 10)", () => {
    expect(calcularCreditos("2027-01", [20])).toMatchObject({ perdidos: true, minutosMulta: 5, multa: 10 });
  });
  it("ejemplo 2: 4, 3 y 2 min → 3 tardanzas, pierde sin multa; la siguiente se cobra", () => {
    expect(calcularCreditos("2027-01", [4, 3, 2])).toMatchObject({ perdidos: true, minutosUsados: 9, minutosMulta: 0 });
    expect(calcularCreditos("2027-01", [4, 3, 2, 6])).toMatchObject({ tardanzas: 4, minutosMulta: 6, multa: 12 });
  });
  it("dos tardanzas aún conservan la tolerancia", () => {
    expect(calcularCreditos("2027-01", [5, 5]).perdidos).toBe(false);
  });
  it("8 y 9 min → cobra el exceso sobre 15", () => {
    expect(calcularCreditos("2027-01", [8, 9])).toMatchObject({ perdidos: true, minutosMulta: 2 });
  });
  it("antes de enero 2027 no está vigente", () => {
    expect(calcularCreditos("2026-12", [20]).vigente).toBe(false);
  });
});
