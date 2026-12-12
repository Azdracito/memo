import { describe, expect, test } from "bun:test";
import { fromPlain, plain, toHtml } from "../web/src/lib/rich";

describe("texte mis en forme", () => {
  test("titres, gras, italique, souligné → HTML", () => {
    expect(toHtml("# Titre\n## Sous\nun *gras* _ital_ +sou+\n")).toBe(
      "<h1>Titre</h1><h2>Sous</h2><div>un <b>gras</b> <i>ital</i> <u>sou</u></div><div><br></div>",
    );
  });
  test("marques collées et mélangées sans ambiguïté", () => {
    expect(toHtml("_a_*_b_*")).toBe("<div><i>a</i><b><i>b</i></b></div>");
  });
  test("le HTML et les caractères spéciaux sont échappés", () => {
    expect(toHtml(fromPlain("<img src=x onerror=alert(1)> a*b_c+d #e"))).toBe(
      "<div>&#60;img src=x onerror=alert(1)&#62; a*b_c+d #e</div>",
    );
  });
  test("texte simple ↔ mis en forme : rien de perdu", () => {
    const t = "# pas un titre\nfichier_nom *étoile* 1+1 \\ fin";
    expect(plain(fromPlain(t))).toBe(t);
    expect(plain("# T\n*gras* et _i_")).toBe("T\ngras et i");
  });
});
