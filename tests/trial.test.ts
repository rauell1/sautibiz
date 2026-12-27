import { describe, expect, it } from "vitest";
import { pictureOf } from "@/lib/goods";
import { createTrial } from "@/lib/trial";

describe("the trial on the home page", () => {
  it("sells, saves after a yes, and answers from the new stock", () => {
    const say = createTrial("en");
    expect(say("How is my shop today?").text).toContain("You have not recorded a sale today.");
    const asked = say("I sold two litres of cooking oil and 3 sugar");
    expect(asked).toMatchObject({ kind: "question", confirm: true, expectsAnswer: true });
    expect(asked.text).toContain("KES 1,120");
    expect(asked.aloud).toBe("2 Cooking oil and 3 Sugar, KES 1,120. Save it?");
    expect(say("yes").kind).toBe("saved");
    expect(say("How much have I sold today?").text).toContain("KES 1,120");
    expect(say("how much cooking oil is left").text).toContain("16 litres");
  });
  it("changes nothing after a no, or when the owner says something else", () => {
    const say = createTrial("en");
    say("sold 3 sugar");
    expect(say("no").text).toContain("Nothing was changed");
    expect(say("yes").kind).toBe("answer");
    say("sold 3 sugar");
    say("what is running low");
    expect(say("yes").kind).toBe("answer");
    expect(say("how many packets of sugar are left").text).toContain("20 packets");
  });
  it("asks how many, and refuses more than there is", () => {
    const say = createTrial("en");
    expect(say("I sold soap")).toMatchObject({ kind: "question", options: ["1", "2", "3", "5"] });
    expect(say("2").text).toContain("2 bars of Soap");
    say("no");
    expect(say("sold 40 soap").text).toContain("You only have 3 bars");
  });
  it("works in Kiswahili and explains what only the app can do", () => {
    const say = createTrial("sw");
    expect(say("nimeuza pakiti tatu za sukari").text).toBe("Umeuza pakiti 3 za Sukari. Jumla ni KES 480. Nihifadhi?");
    expect(say("ndiyo").text).toContain("Mauzo yamehifadhiwa.");
    expect(say("soma ujumbe").text).toContain("Fungua duka la mfano");
    expect(say("nimeuza viatu viwili").text).toContain("sukari, mkate");
  });
});

describe("pictures of goods", () => {
  const picture = (name: string, unit = "piece", aliases: string[] = []) => pictureOf({ name, unit, aliases });
  it("finds a picture by name, in either language", () => {
    expect(picture("Maize flour")).toBe("flour");
    expect(picture("Sukari")).toBe("sugar");
    expect(picture("Mafuta ya kupikia")).toBe("oil");
    expect(picture("Brand X", "packet", ["maziwa"])).toBe("milk");
  });
  it("falls back to the unit, then to a carton", () => {
    expect(picture("Paint", "tin")).toBe("tin");
    expect(picture("Cement", "bag")).toBe("sack");
    expect(picture("Umbrella")).toBe("carton");
  });
});
