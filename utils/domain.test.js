const test = require("node:test");
const assert = require("node:assert");
const { parseName } = require("./domain");

test("accepts the forms users send", () => {
  for (const input of [
    "nom",
    "Nom",
    "nom.uz",
    "NOM.UZ",
    "nom.uz.",
    "www.nom.uz",
    "https://nom.uz",
    "http://www.nom.uz/",
    "https://nom.uz/page?a=1#x",
    "https://nom.uz:443",
    "@nom",
    "«nom.uz»",
    "nom.uz!",
    "  nom.uz  ",
  ]) {
    assert.deepStrictEqual(parseName(input), { name: "nom" }, input);
  }
  assert.deepStrictEqual(parseName("my-shop2"), { name: "my-shop2" });
});

test("rejects other zones and invalid names", () => {
  for (const input of [
    "nom.com",
    "https://nom.org",
    "nom.asia",
    "nom.co.uz",
    "blog.nom.uz",
    "-nom",
    "nom-",
    "no_m",
    "o'zbek",
    "салом",
    "салом.uz",
    "ab--cd",
    "a".repeat(64),
    "",
    "...",
  ]) {
    assert.ok(parseName(input).error, input);
  }
});
