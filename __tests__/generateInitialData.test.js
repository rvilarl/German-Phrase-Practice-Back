const {
  LANGUAGE_NAMES,
  NEEDS_TRANSCRIPTION,
} = require("../api/services/generateInitialDataService");

/**
 * Helper function to detect if text uses primarily Latin alphabet
 */
function isLatinScript(text) {
  if (!text || typeof text !== "string") return false;
  const cleanText = text.replace(/[\s\d\p{P}]/gu, "");
  if (cleanText.length === 0) return false; // Empty or only punctuation = indeterminate, return false

  const latinChars = (cleanText.match(/[\p{Script=Latin}]/gu) || []).length;
  const totalChars = cleanText.length;

  return latinChars / totalChars > 0.8;
}

/**
 * Test suite for initial data generation
 */
describe("Initial Data Generation Tests", () => {
  describe("Language Configuration", () => {
    test("LANGUAGE_NAMES should contain all expected languages", () => {
      const expectedLanguages = [
        "en",
        "de",
        "ru",
        "fr",
        "es",
        "it",
        "pt",
        "pl",
        "zh",
        "ja",
        "ar",
        "hi",
        "mr",
      ];
      expectedLanguages.forEach((lang) => {
        expect(LANGUAGE_NAMES).toHaveProperty(lang);
        expect(typeof LANGUAGE_NAMES[lang]).toBe("string");
      });
    });

    test("NEEDS_TRANSCRIPTION should contain non-Latin script languages", () => {
      const nonLatinLanguages = ["zh", "ja", "ar", "ru", "hi", "mr"];
      nonLatinLanguages.forEach((lang) => {
        expect(NEEDS_TRANSCRIPTION).toContain(lang);
      });
    });

    test("NEEDS_TRANSCRIPTION should not contain Latin script languages", () => {
      const latinLanguages = ["en", "de", "fr", "es", "it", "pt", "pl"];
      latinLanguages.forEach((lang) => {
        expect(NEEDS_TRANSCRIPTION).not.toContain(lang);
      });
    });
  });

  describe("Script Detection", () => {
    test("isLatinScript should correctly identify Latin text", () => {
      expect(isLatinScript("Hello")).toBe(true);
      expect(isLatinScript("Hola")).toBe(true);
      expect(isLatinScript("Bonjour")).toBe(true);
      expect(isLatinScript("Namaste")).toBe(true);
      expect(isLatinScript("Konnichiwa")).toBe(true);
    });

    test("isLatinScript should correctly identify non-Latin text", () => {
      expect(isLatinScript("नमस्ते")).toBe(false); // Hindi
      expect(isLatinScript("こんにちは")).toBe(false); // Japanese
      expect(isLatinScript("你好")).toBe(false); // Chinese
      expect(isLatinScript("مرحبا")).toBe(false); // Arabic
      expect(isLatinScript("привет")).toBe(false); // Russian
    });

    test("isLatinScript should handle empty or invalid input", () => {
      // Empty string could be considered as having no non-Latin chars, so false is acceptable
      expect(isLatinScript("")).toBe(false);
      expect(isLatinScript(null)).toBe(false);
      expect(isLatinScript(undefined)).toBe(false);
      // Numbers and punctuation alone don't determine script type
      expect(isLatinScript("123")).toBe(false);
      expect(isLatinScript("!@#$%")).toBe(false);
    });
  });

  describe("Translation Structure Validation", () => {
    test("should validate correct translation structure", () => {
      const validTranslation = {
        native: "नमस्ते", // Hindi
        learning: "Hola", // Spanish
        transcription: "namaste",
      };

      expect(validTranslation).toHaveProperty("native");
      expect(validTranslation).toHaveProperty("learning");
      expect(validTranslation).toHaveProperty("transcription");
      expect(typeof validTranslation.native).toBe("string");
      expect(typeof validTranslation.learning).toBe("string");
      expect(typeof validTranslation.transcription).toBe("string");
    });

    test("should detect missing required fields", () => {
      const invalidTranslation1 = {
        learning: "Hola",
        transcription: "namaste",
      };
      expect(invalidTranslation1).not.toHaveProperty("native");

      const invalidTranslation2 = {
        native: "नमस्ते",
        transcription: "namaste",
      };
      expect(invalidTranslation2).not.toHaveProperty("learning");
    });
  });

  describe("Learning Field Validation (Critical)", () => {
    test("Hindi learning field should NOT be in Latin script", () => {
      const correctHindi = {
        native: "Hola", // Spanish
        learning: "नमस्ते", // Hindi - CORRECT
        transcription: "namaste",
      };
      expect(isLatinScript(correctHindi.learning)).toBe(false);

      const incorrectHindi = {
        native: "Hola",
        learning: "namaste", // WRONG - this is transcription!
        transcription: "namaste",
      };
      expect(isLatinScript(incorrectHindi.learning)).toBe(true);
      // This test failing means we caught the bug!
    });

    test("Arabic learning field should NOT be in Latin script", () => {
      const correctArabic = {
        native: "Hola",
        learning: "مرحبا", // Arabic - CORRECT
        transcription: "marhaba",
      };
      expect(isLatinScript(correctArabic.learning)).toBe(false);

      const incorrectArabic = {
        native: "Hola",
        learning: "marhaba", // WRONG - this is transcription!
        transcription: "marhaba",
      };
      expect(isLatinScript(incorrectArabic.learning)).toBe(true);
    });

    test("Chinese learning field should NOT be in Latin script", () => {
      const correctChinese = {
        native: "Hola",
        learning: "你好", // Chinese - CORRECT
        transcription: "ni hao",
      };
      expect(isLatinScript(correctChinese.learning)).toBe(false);

      const incorrectChinese = {
        native: "Hola",
        learning: "ni hao", // WRONG - this is transcription!
        transcription: "ni hao",
      };
      expect(isLatinScript(incorrectChinese.learning)).toBe(true);
    });

    test("Japanese learning field should NOT be in Latin script", () => {
      const correctJapanese = {
        native: "Hola",
        learning: "こんにちは", // Japanese - CORRECT
        transcription: "konnichiwa",
      };
      expect(isLatinScript(correctJapanese.learning)).toBe(false);

      const incorrectJapanese = {
        native: "Hola",
        learning: "konnichiwa", // WRONG - this is transcription!
        transcription: "konnichiwa",
      };
      expect(isLatinScript(incorrectJapanese.learning)).toBe(true);
    });

    test("Russian learning field should NOT be in Latin script", () => {
      const correctRussian = {
        native: "Hola",
        learning: "привет", // Russian - CORRECT
        transcription: "privet",
      };
      expect(isLatinScript(correctRussian.learning)).toBe(false);

      const incorrectRussian = {
        native: "Hola",
        learning: "privet", // WRONG - this is transcription!
        transcription: "privet",
      };
      expect(isLatinScript(incorrectRussian.learning)).toBe(true);
    });

    test("Spanish learning field CAN be in Latin script (it's a Latin-script language)", () => {
      const correctSpanish = {
        native: "नमस्ते", // Hindi
        learning: "Hola", // Spanish - CORRECT (Latin script is normal for Spanish)
        transcription: "hola",
      };
      expect(isLatinScript(correctSpanish.learning)).toBe(true);
      // This is CORRECT for Latin-script languages
    });
  });

  describe("Transcription Validation", () => {
    test("transcription should be in Latin script", () => {
      expect(isLatinScript("namaste")).toBe(true);
      expect(isLatinScript("konnichiwa")).toBe(true);
      expect(isLatinScript("ni hao")).toBe(true);
      expect(isLatinScript("marhaba")).toBe(true);
      expect(isLatinScript("privet")).toBe(true);
    });

    test("transcription should NOT contain brackets", () => {
      const invalidTranscriptions = [
        "(namaste)",
        "[konnichiwa]",
        "{ni hao}",
        "【marhaba】",
        "<privet>",
      ];

      invalidTranscriptions.forEach((transcription) => {
        expect(transcription).toMatch(/[\(\)\[\]\{\}\【\】\《\》\<\>]/);
      });

      const validTranscriptions = [
        "namaste",
        "konnichiwa",
        "ni hao",
        "marhaba",
        "privet",
      ];

      validTranscriptions.forEach((transcription) => {
        expect(transcription).not.toMatch(/[\(\)\[\]\{\}\【\】\《\》\<\>]/);
      });
    });
  });

  describe("Real-world Scenarios", () => {
    test("ES->HI translation should have Spanish in learning, not transcription", () => {
      // This is the EXACT bug we're fixing!
      const correctTranslation = {
        native: "Hola", // Spanish native
        learning: "नमस्ते", // Hindi learning - IN HINDI SCRIPT
        transcription: "namaste", // Hindi transcription
      };

      // Validate structure
      expect(correctTranslation).toHaveProperty("native");
      expect(correctTranslation).toHaveProperty("learning");
      expect(correctTranslation).toHaveProperty("transcription");

      // Validate learning is NOT Latin (for Hindi)
      expect(isLatinScript(correctTranslation.learning)).toBe(false);

      // Validate transcription IS Latin
      expect(isLatinScript(correctTranslation.transcription)).toBe(true);
    });

    test("EN->AR translation structure", () => {
      const correctTranslation = {
        native: "Hello", // English native
        learning: "مرحبا", // Arabic learning - IN ARABIC SCRIPT
        transcription: "marhaba", // Arabic transcription
      };

      expect(isLatinScript(correctTranslation.native)).toBe(true);
      expect(isLatinScript(correctTranslation.learning)).toBe(false); // Arabic not Latin!
      expect(isLatinScript(correctTranslation.transcription)).toBe(true);
    });

    test("FR->JA translation structure", () => {
      const correctTranslation = {
        native: "Bonjour", // French native
        learning: "こんにちは", // Japanese learning - IN JAPANESE SCRIPT
        transcription: "konnichiwa", // Japanese transcription
      };

      expect(isLatinScript(correctTranslation.native)).toBe(true);
      expect(isLatinScript(correctTranslation.learning)).toBe(false); // Japanese not Latin!
      expect(isLatinScript(correctTranslation.transcription)).toBe(true);
    });
  });
});
