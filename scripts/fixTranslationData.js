/**
 * Script to fix existing phrases where learning_text contains transcription instead of actual translation
 *
 * This script:
 * 1. Identifies phrases where learning_text is in Latin script but shouldn't be
 * 2. Regenerates correct translations using AI
 * 3. Updates the database with corrected data
 *
 * Usage:
 *   node scripts/fixTranslationData.js [--dry-run] [--user-id=USER_ID]
 *
 * Options:
 *   --dry-run: Show what would be fixed without actually updating the database
 *   --user-id=USER_ID: Only fix phrases for specific user (optional)
 */

require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// Initialize clients
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// Constants
const NEEDS_TRANSCRIPTION = ["zh", "ja", "ar", "ru", "hi"];

const LANGUAGE_NAMES = {
  en: "English",
  de: "German",
  ru: "Russian",
  fr: "French",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  pl: "Polish",
  zh: "Chinese",
  ja: "Japanese",
  ar: "Arabic",
  hi: "Hindi",
};

/**
 * Detect if text uses primarily Latin alphabet
 */
function isLatinScript(text) {
  if (!text || typeof text !== "string") return false;
  const cleanText = text.replace(/[\s\d\p{P}]/gu, "");
  if (cleanText.length === 0) return false; // Empty or only punctuation = indeterminate

  const latinChars = (cleanText.match(/[\p{Script=Latin}]/gu) || []).length;
  const totalChars = cleanText.length;

  return latinChars / totalChars > 0.8;
}

/**
 * Check if a phrase needs fixing
 */
function needsFix(phrase, learningLanguageCode) {
  // Only check languages that need transcription
  if (!NEEDS_TRANSCRIPTION.includes(learningLanguageCode)) {
    return false;
  }

  // If learning_text is in Latin script but shouldn't be, it needs fixing
  return isLatinScript(phrase.learning_text);
}

/**
 * Regenerate translation for a single phrase
 */
async function regenerateTranslation(
  englishText,
  nativeLanguage,
  learningLanguage,
  needsTranscription
) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite-preview-09-2025" });

  const prompt = `You are a professional translator. Translate the English phrase to both ${nativeLanguage} and ${learningLanguage}.

English phrase: "${englishText}"

CRITICAL REQUIREMENTS:
1. "native": Translation in ${nativeLanguage} (in ${nativeLanguage} script)
2. "learning": Translation in ${learningLanguage} (in ${learningLanguage} script - NOT transcription!)
3. ${needsTranscription ? `"transcription": Latin alphabet romanization of ${learningLanguage} word ONLY` : "No transcription needed"}

${needsTranscription
      ? `
IMPORTANT:
- "learning" must be in ${learningLanguage} script (e.g., Hindi: "नमस्ते", Arabic: "مرحبا", Chinese: "你好")
- "transcription" must be Latin alphabet ONLY (e.g., "namaste", "marhaba", "ni hao")
- These are TWO SEPARATE FIELDS with different values!
`
      : ""
    }

Return ONLY a JSON object with this structure:
{
  "native": "${nativeLanguage} translation in ${nativeLanguage} script",
  "learning": "${learningLanguage} translation in ${learningLanguage} script"${needsTranscription ? ',\n  "transcription": "Latin alphabet romanization"' : ""
    }
}

No additional text or explanations.`;

  const result = await model.generateContent(prompt);
  const response = result.response.text();

  // Parse JSON response
  const translation = JSON.parse(
    response
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim()
  );

  return translation;
}

/**
 * Fix phrases for a specific user
 */
async function fixPhrasesForUser(userId, dryRun = false) {
  console.log(`\n${"=".repeat(80)}`);
  console.log(`Processing user: ${userId}`);
  console.log(`${"=".repeat(80)}\n`);

  // Get user's language profile
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (profileError || !profile) {
    console.error(`❌ Error: Could not find profile for user ${userId}`);
    return { fixed: 0, errors: 0 };
  }

  const nativeLanguage = profile.native_language;
  const learningLanguage = profile.learning_language;
  const nativeLangName = LANGUAGE_NAMES[nativeLanguage];
  const learningLangName = LANGUAGE_NAMES[learningLanguage];

  console.log(`Language pair: ${nativeLangName} → ${learningLangName}`);

  // Check if learning language needs transcription
  const needsTranscription = NEEDS_TRANSCRIPTION.includes(learningLanguage);

  if (!needsTranscription) {
    console.log(`✅ ${learningLangName} doesn't need transcription. Skipping.\n`);
    return { fixed: 0, errors: 0 };
  }

  console.log(`🔍 Checking phrases for issues...\n`);

  // Get all phrases for this user
  const { data: phrases, error: phrasesError } = await supabase
    .from("phrases")
    .select("*")
    .eq("user_id", userId);

  if (phrasesError || !phrases) {
    console.error(`❌ Error: Could not fetch phrases for user ${userId}`);
    return { fixed: 0, errors: 0 };
  }

  console.log(`Total phrases: ${phrases.length}`);

  // Find phrases that need fixing
  const phrasesToFix = phrases.filter((phrase) =>
    needsFix(phrase, learningLanguage)
  );

  console.log(`Phrases needing fix: ${phrasesToFix.length}\n`);

  if (phrasesToFix.length === 0) {
    console.log(`✅ No phrases need fixing for this user.\n`);
    return { fixed: 0, errors: 0 };
  }

  // Process each phrase
  let fixed = 0;
  let errors = 0;

  for (const phrase of phrasesToFix) {
    try {
      console.log(`\n${"-".repeat(80)}`);
      console.log(`Phrase ID: ${phrase.id}`);
      console.log(`Native: ${phrase.native_text}`);
      console.log(`Learning (WRONG): ${phrase.learning_text}`);
      console.log(`Transcription: ${phrase.transcription || "N/A"}`);

      if (dryRun) {
        console.log(`[DRY RUN] Would regenerate translation for this phrase`);
        fixed++;
        continue;
      }

      // Regenerate translation
      // We'll use native_text as the source since it's the correct one
      const newTranslation = await regenerateTranslation(
        phrase.native_text,
        learningLangName,
        learningLangName, // Both should be learning language
        needsTranscription
      );

      console.log(`\n✅ New translation generated:`);
      console.log(`Learning (CORRECT): ${newTranslation.learning}`);
      console.log(`Transcription: ${newTranslation.transcription || "N/A"}`);

      // Update database
      const { error: updateError } = await supabase
        .from("phrases")
        .update({
          learning_text: newTranslation.learning,
          transcription: newTranslation.transcription || phrase.transcription,
        })
        .eq("id", phrase.id);

      if (updateError) {
        console.error(`❌ Error updating phrase ${phrase.id}:`, updateError);
        errors++;
      } else {
        console.log(`✅ Phrase ${phrase.id} updated successfully`);
        fixed++;
      }

      // Small delay to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 1000));
    } catch (error) {
      console.error(`❌ Error processing phrase ${phrase.id}:`, error.message);
      errors++;
    }
  }

  console.log(`\n${"=".repeat(80)}`);
  console.log(`Summary for user ${userId}:`);
  console.log(`Fixed: ${fixed}`);
  console.log(`Errors: ${errors}`);
  console.log(`${"=".repeat(80)}\n`);

  return { fixed, errors };
}

/**
 * Main function
 */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const userIdArg = args.find((arg) => arg.startsWith("--user-id="));
  const specificUserId = userIdArg ? userIdArg.split("=")[1] : null;

  console.log("\n" + "=".repeat(80));
  console.log("PHRASE TRANSLATION FIX SCRIPT");
  console.log("=".repeat(80));
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`);
  console.log(
    `Target: ${specificUserId ? `User ${specificUserId}` : "All users"}`
  );
  console.log("=".repeat(80) + "\n");

  if (dryRun) {
    console.log("⚠️  DRY RUN MODE: No changes will be made to the database\n");
  } else {
    console.log("⚠️  LIVE MODE: Database will be updated!\n");
    console.log(
      "Press Ctrl+C within 5 seconds to cancel, or wait to continue...\n"
    );
    await new Promise((resolve) => setTimeout(resolve, 5000));
    console.log("Starting...\n");
  }

  try {
    let totalFixed = 0;
    let totalErrors = 0;

    if (specificUserId) {
      // Fix specific user
      const { fixed, errors } = await fixPhrasesForUser(specificUserId, dryRun);
      totalFixed += fixed;
      totalErrors += errors;
    } else {
      // Get all users with learning languages that need transcription
      const { data: profiles, error: profilesError } = await supabase
        .from("user_profiles")
        .select("user_id, learning_language")
        .in("learning_language", NEEDS_TRANSCRIPTION);

      if (profilesError || !profiles || profiles.length === 0) {
        console.log("No users found with languages that need transcription.\n");
        return;
      }

      console.log(`Found ${profiles.length} users to check\n`);

      // Fix each user
      for (const profile of profiles) {
        const { fixed, errors } = await fixPhrasesForUser(
          profile.user_id,
          dryRun
        );
        totalFixed += fixed;
        totalErrors += errors;
      }
    }

    console.log("\n" + "=".repeat(80));
    console.log("FINAL SUMMARY");
    console.log("=".repeat(80));
    console.log(`Total phrases fixed: ${totalFixed}`);
    console.log(`Total errors: ${totalErrors}`);
    console.log("=".repeat(80) + "\n");

    if (dryRun) {
      console.log("✅ Dry run complete. Run without --dry-run to apply changes.");
    } else {
      console.log("✅ Fix complete!");
    }
  } catch (error) {
    console.error("\n❌ Fatal error:", error);
    process.exit(1);
  }
}

// Run main function
if (require.main === module) {
  main().catch(console.error);
}

module.exports = {
  fixPhrasesForUser,
  needsFix,
  isLatinScript,
};
