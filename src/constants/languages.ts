export const SUPPORTED_LANGUAGES = ['en', 'ar', 'ku', 'hi'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

export interface LanguageMeta {
  readonly code: SupportedLanguage;
  readonly name: string;
  readonly nativeName: string;
  readonly dir: 'ltr' | 'rtl' | 'auto';
  readonly shortCode: string;
}

export const LANGUAGE_META: Readonly<Record<SupportedLanguage, LanguageMeta>> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    dir: 'ltr',
    shortCode: 'EN',
  },
  ar: {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    dir: 'rtl',
    shortCode: 'AR',
  },
  ku: {
    code: 'ku',
    name: 'Kurdish',
    nativeName: 'کوردی',
    dir: 'rtl',
    shortCode: 'KU',
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    dir: 'ltr',
    shortCode: 'HI',
  },
};

export function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export interface PatientUiStrings {
  readonly guideBadge: string;
  readonly selectLanguage: string;
  readonly genericNameLabel: string;
  readonly audioHeading: string;
  readonly audioSubtitle: string;
  readonly audioLoading: string;
  readonly audioGenerating: string;
  readonly audioUnavailable: string;
  readonly audioRetryCheck: string;
  readonly playAudio: string;
  readonly pauseAudio: string;
  readonly replayAudio: string;
  readonly muteAudio: string;
  readonly unmuteAudio: string;
  readonly audioLoadError: string;
  readonly audioProgressAria: string;
  readonly usageInstructions: string;
  readonly description: string;
  readonly indications: string;
  readonly warnings: string;
  readonly sideEffects: string;
  readonly noSectionContent: string;
  readonly notFoundTitle: string;
  readonly notFoundDescription: string;
  readonly loadErrorTitle: string;
  readonly loadErrorDescription: string;
  readonly retry: string;
  readonly disclaimer: string;
  readonly feedbackHeading: string;
  readonly feedbackSubtitle: string;
  readonly feedbackRatingLabel: string;
  readonly feedbackStarLabel: (star: number) => string;
  readonly feedbackRatingDescriptions: readonly [string, string, string, string, string];
  readonly feedbackCommentLabel: string;
  readonly feedbackCommentPlaceholder: string;
  readonly feedbackSubmitButton: string;
  readonly feedbackSubmittingButton: string;
  readonly feedbackRatingRequired: string;
  readonly feedbackCommentTooLong: string;
  readonly feedbackCommentInvalid: string;
  readonly feedbackSubmitError: string;
  readonly feedbackRateLimited: string;
  readonly feedbackSuccessTitle: string;
  readonly feedbackSuccessDesc: string;
  readonly googleReviewTitle: string;
  readonly googleReviewHint: string;
  readonly googleReviewButton: string;
}

export const PATIENT_UI_STRINGS: Readonly<Record<SupportedLanguage, PatientUiStrings>> = {
  en: {
    guideBadge: 'Patient Medicine Guide',
    selectLanguage: 'Choose language',
    genericNameLabel: 'Generic name',
    audioHeading: 'Audio Medicine Guide',
    audioSubtitle: 'Listen to spoken instructions in English',
    audioLoading: 'Loading English audio guide…',
    audioGenerating: 'English audio guidance is currently being prepared. Please check back in a moment.',
    audioUnavailable: 'Audio guidance is temporarily unavailable in English for this medicine.',
    audioRetryCheck: 'Check audio again',
    playAudio: 'Play audio',
    pauseAudio: 'Pause audio',
    replayAudio: 'Replay from beginning',
    muteAudio: 'Mute audio',
    unmuteAudio: 'Unmute audio',
    audioLoadError: 'Audio playback could not be started right now. Please try again.',
    audioProgressAria: 'Audio playback progress',
    usageInstructions: 'How to Take This Medicine',
    description: 'About This Medicine',
    indications: 'What It Is Used For',
    warnings: 'Important Warnings',
    sideEffects: 'Possible Side Effects',
    noSectionContent: 'No specific information has been listed for this section.',
    notFoundTitle: 'Medicine information not found',
    notFoundDescription:
      'This QR label may be inactive or no longer available. Please contact your dispensing pharmacy for assistance.',
    loadErrorTitle: 'Unable to load medicine information',
    loadErrorDescription:
      'We could not retrieve this medicine sheet right now. Please try again in a moment.',
    retry: 'Try again',
    disclaimer:
      'This medication information is provided by Almana Hospital Pharmacy. Always follow your prescribing doctor or pharmacist’s instructions.',
    feedbackHeading: 'Was this information helpful?',
    feedbackSubtitle:
      'Your rating helps Almana Hospital Pharmacy keep medication guidance clear for patients.',
    feedbackRatingLabel: 'Select a rating from 1 to 5 stars',
    feedbackStarLabel: (star) => `${star} out of 5 stars`,
    feedbackRatingDescriptions: [
      'Not clear',
      'Needs improvement',
      'Helpful',
      'Very clear',
      'Extremely helpful',
    ],
    feedbackCommentLabel: 'Written comment (optional)',
    feedbackCommentPlaceholder:
      'Share any note or suggestion to make these instructions clearer…',
    feedbackSubmitButton: 'Submit Feedback',
    feedbackSubmittingButton: 'Submitting…',
    feedbackRatingRequired: 'Please select a star rating before submitting.',
    feedbackCommentTooLong: 'Comments must be 1000 characters or fewer.',
    feedbackCommentInvalid: 'Please enter plain text without HTML or script markup.',
    feedbackSubmitError:
      'Unable to submit your feedback right now. Please try again.',
    feedbackRateLimited:
      'Several feedback submissions were received recently. Please wait a moment before trying again.',
    feedbackSuccessTitle: 'Thank you for your feedback',
    feedbackSuccessDesc:
      'Your feedback has been recorded with Almana Hospital Pharmacy.',
    googleReviewTitle: 'Share publicly on Google Maps',
    googleReviewHint:
      'Your feedback above stays with our pharmacy team. If you would also like to publish a public review, you can share it directly on Google Maps.',
    googleReviewButton: 'Share your review on Google Maps',
  },
  ar: {
    guideBadge: 'دليل الدواء للمريض',
    selectLanguage: 'اختر اللغة',
    genericNameLabel: 'الاسم العلمي',
    audioHeading: 'الدليل الصوتي للدواء',
    audioSubtitle: 'استمع إلى تعليمات الاستخدام باللغة العربية',
    audioLoading: 'جارٍ تحميل الدليل الصوتي باللغة العربية…',
    audioGenerating: 'يجري تجهيز الدليل الصوتي باللغة العربية حالياً. يرجى المحاولة بعد قليل.',
    audioUnavailable: 'الدليل الصوتي غير متوفر مؤقتاً باللغة العربية لهذا الدواء.',
    audioRetryCheck: 'التحقق من توفر الصوت',
    playAudio: 'تشغيل الصوت',
    pauseAudio: 'إيقاف مؤقت',
    replayAudio: 'إعادة التشغيل من البداية',
    muteAudio: 'كتم الصوت',
    unmuteAudio: 'إلغاء كتم الصوت',
    audioLoadError: 'تعذر تشغيل الملف الصوتي حالياً. يرجى المحاولة مرة أخرى.',
    audioProgressAria: 'شريط تقدم الصوت',
    usageInstructions: 'طريقة الاستخدام',
    description: 'نبذة عن الدواء',
    indications: 'دواعي الاستعمال',
    warnings: 'تحذيرات هامة',
    sideEffects: 'الآثار الجانبية المحتملة',
    noSectionContent: 'لا توجد معلومات إضافية مدرجة لهذا القسم.',
    notFoundTitle: 'معلومات الدواء غير متوفرة',
    notFoundDescription:
      'قد يكون رمز QR غير نشط أو لم يعد متاحاً. يرجى مراجعة صيدلية المستشفى للمساعدة.',
    loadErrorTitle: 'تعذر تحميل معلومات الدواء',
    loadErrorDescription: 'لم نتمكن من عرض بيانات هذا الدواء حالياً. يرجى المحاولة مرة أخرى.',
    retry: 'إعادة المحاولة',
    disclaimer:
      'تُقدَّم هذه المعلومات الدوائية من صيدلية مستشفى المانع. يُرجى دائماً اتباع تعليمات الطبيب أو الصيدلي المختص.',
    feedbackHeading: 'هل كانت المعلومات واضحة؟',
    feedbackSubtitle:
      'يساعدنا تقييمك على تطوير إرشادات الدواء وجعلها أكثر وضوحاً لمرضى مستشفى المانع.',
    feedbackRatingLabel: 'اختر تقييماً من 1 إلى 5 نجوم',
    feedbackStarLabel: (star) => `${star} من 5 نجوم`,
    feedbackRatingDescriptions: [
      'غير واضحة',
      'بحاجة لتحسين',
      'مفيدة',
      'واضحة جداً',
      'ممتازة وواضحة جداً',
    ],
    feedbackCommentLabel: 'ملاحظات إضافية (اختياري)',
    feedbackCommentPlaceholder:
      'شاركنا أي ملاحظة تساعدنا في توضيح إرشادات الدواء بشكل أفضل…',
    feedbackSubmitButton: 'إرسال التقييم',
    feedbackSubmittingButton: 'جارٍ الإرسال…',
    feedbackRatingRequired: 'يرجى اختيار عدد النجوم قبل إرسال التقييم.',
    feedbackCommentTooLong: 'يجب ألا تتجاوز الملاحظات 1000 حرف.',
    feedbackCommentInvalid: 'يرجى إدخال نص عادي دون وسوم برمجية أو أكواد.',
    feedbackSubmitError:
      'تعذر إرسال تقييمك حالياً. يرجى المحاولة مرة أخرى.',
    feedbackRateLimited:
      'تم إرسال عدة تقييمات مؤخراً. يرجى الانتظار قليلاً قبل المحاولة مجدداً.',
    feedbackSuccessTitle: 'شكراً لك على تقييمك',
    feedbackSuccessDesc:
      'تم حفظ ملاحظاتك لدى فريق صيدلية مستشفى المانع بنجاح.',
    googleReviewTitle: 'شارك تجربتك علناً على Google Maps',
    googleReviewHint:
      'يُحفظ تقييمك أعلاه داخلياً لدى الصيدلية. وإذا رغبت في نشر تقييم عام، يمكنك مشاركته مباشرة عبر Google Maps.',
    googleReviewButton: 'شارك تقييمك على Google Maps',
  },
  ku: {
    guideBadge: 'ڕێنمایی دەرمان بۆ نەخۆش',
    selectLanguage: 'زمان هەڵبژێرە',
    genericNameLabel: 'ناوی زانستی',
    audioHeading: 'ڕێنمایی دەنگی دەرمان',
    audioSubtitle: 'گوێ لە ڕێنمایی بەکارهێنانی دەرمان بگرە بە زمانی کوردی',
    audioLoading: 'بارکردنی ڕێنمایی دەنگی کوردی…',
    audioGenerating: 'ڕێنمایی دەنگی کوردی لە ئێستادا ئامادە دەکرێت. تکایە کەمێکی تر هەوڵبدەرەوە.',
    audioUnavailable: 'ڕێنمایی دەنگی بە زمانی کوردی بۆ ئەم دەرمانە بە شێوەیەکی کاتی بەردەست نییە.',
    audioRetryCheck: 'پشکنینەوەی دەنگ',
    playAudio: 'لێدانی دەنگ',
    pauseAudio: 'وەستاندنی کاتی',
    replayAudio: 'لێدانەوە لە سەرەتاوە',
    muteAudio: 'بێدەنگکردن',
    unmuteAudio: 'کردنەوەی دەنگ',
    audioLoadError: 'لێدانی دەنگ لە ئێستادا سەرکەوتوو نەبوو. تکایە دووبارە هەوڵبدەرەوە.',
    audioProgressAria: 'پێشکەوتنی لێدانی دەنگ',
    usageInstructions: 'چۆنیەتی بەکارهێنان',
    description: 'دەربارەی ئەم دەرمانە',
    indications: 'بۆ چی بەکاردێت',
    warnings: 'ئاگادارییە گرنگەکان',
    sideEffects: 'کاریگەرییە لاوەکییە ئەگەرییەکان',
    noSectionContent: 'هیچ زانیارییەکی دیاریکراو بۆ ئەم بەشە تۆمار نەکراوە.',
    notFoundTitle: 'زانیاری دەرمان نەدۆزرایەوە',
    notFoundDescription:
      'لەوانەیە ئەم کۆدی QRە چالاک نەبێت. تکایە پەیوەندی بە دەرمانخانەی نەخۆشخانەوە بکە.',
    loadErrorTitle: 'ناتوانرێت زانیاری دەرمان بار بکرێت',
    loadErrorDescription: 'تکایە چەند ساتێکی تر دووبارە هەوڵبدەرەوە.',
    retry: 'دووبارە هەوڵبدەرەوە',
    disclaimer:
      'ئەم زانیارییە دەرمانییانە لەلایەن دەرمانخانەی نەخۆشخانەوە دابینکراون. هەمیشە پەیڕەوی ڕێنمایی پزیشک یان دەرمانسازەکەت بکە.',
    feedbackHeading: 'ئایا ئەم زانیارییانە ڕوون و سوودبەخش بوون؟',
    feedbackSubtitle:
      'هەڵسەنگاندنەکەت یارمەتیمان دەدات ڕێنمایی دەرمانەکان باشتر بکەین بۆ نەخۆشەکان.',
    feedbackRatingLabel: 'هەڵسەنگاندن لە 1 تا 5 ئەستێرە هەڵبژێرە',
    feedbackStarLabel: (star) => `${star} لە 5 ئەستێرە`,
    feedbackRatingDescriptions: [
      'ڕوون نەبوو',
      'پێویستی بە باشترکردن هەیە',
      'سوودبەخش بوو',
      'زۆر ڕوون بوو',
      'نایاب و زۆر سوودبەخش بوو',
    ],
    feedbackCommentLabel: 'سەرنجی زیاتر (ئارەزوومەندانە)',
    feedbackCommentPlaceholder:
      'هەر پێشنیارێکت هەیە بۆ ڕوونترکردنی ڕێنماییەکان لێرە بینووسە…',
    feedbackSubmitButton: 'ناردنی هەڵسەنگاندن',
    feedbackSubmittingButton: 'خەریکە دەنێردرێت…',
    feedbackRatingRequired: 'تکایە پێش ناردن ژمارەی ئەستێرەکان هەڵبژێرە.',
    feedbackCommentTooLong: 'سەرنجەکە نابێت لە 1000 پیت زیاتر بێت.',
    feedbackCommentInvalid: 'تکایە تەنها دەقی ئاسایی بنووسە بەبێ کۆد.',
    feedbackSubmitError:
      'نەتوانرا هەڵسەنگاندنەکەت بنێردرێت. تکایە دووبارە هەوڵبدەرەوە.',
    feedbackRateLimited:
      'چەند هەڵسەنگاندنێک لە ماوەیەکی کورتدا نێردراوە. تکایە کەمێک چاوەڕێ بکە.',
    feedbackSuccessTitle: 'سوپاس بۆ هەڵسەنگاندنەکەت',
    feedbackSuccessDesc:
      'تێبینییەکانت بە سەرکەوتوویی لای دەرمانخانەی نەخۆشخانەی المانع تۆمار کران.',
    googleReviewTitle: 'ئەزموونەکەت لەسەر Google Maps بڵاوبکەرەوە',
    googleReviewHint:
      'هەڵسەنگاندنی سەرەوە تایبەتە بە تیمی دەرمانخانەکەمان. ئەگەر دەتەوێت هەڵسەنگاندنی گشتی بڵاوبکەیتەوە، دەتوانیت ڕاستەوخۆ لەسەر Google Maps بینووسیت.',
    googleReviewButton: 'هەڵسەنگاندنەکەت لەسەر Google Maps هاوبەش بکە',
  },
  hi: {
    guideBadge: 'रोगी दवा मार्गदर्शिका',
    selectLanguage: 'भाषा चुनें',
    genericNameLabel: 'जेनेरिक नाम',
    audioHeading: 'ऑडियो दवा निर्देश',
    audioSubtitle: 'हिंदी में दवा के निर्देश सुनें',
    audioLoading: 'हिंदी ऑडियो निर्देश लोड हो रहे हैं…',
    audioGenerating: 'हिंदी ऑडियो निर्देश अभी तैयार किए जा रहे हैं। कृपया कुछ देर बाद पुनः जांचें।',
    audioUnavailable: 'इस दवा के लिए हिंदी में ऑडियो निर्देश अस्थायी रूप से उपलब्ध नहीं हैं।',
    audioRetryCheck: 'ऑडियो फिर से जांचें',
    playAudio: 'ऑडियो चलाएं',
    pauseAudio: 'ऑडियो रोकें',
    replayAudio: 'शुरुआत से चलाएं',
    muteAudio: 'आवाज़ बंद करें',
    unmuteAudio: 'आवाज़ चालू करें',
    audioLoadError: 'ऑडियो अभी चलाया नहीं जा सका। कृपया पुनः प्रयास करें।',
    audioProgressAria: 'ऑडियो प्लेबैक प्रगति',
    usageInstructions: 'दवा लेने का तरीका',
    description: 'दवा के बारे में',
    indications: 'उपयोग',
    warnings: 'महत्वपूर्ण चेतावनियाँ',
    sideEffects: 'संभावित दुष्प्रभाव',
    noSectionContent: 'इस अनुभाग के लिए कोई विशिष्ट जानकारी दर्ज नहीं की गई है।',
    notFoundTitle: 'दवा की जानकारी उपलब्ध नहीं है',
    notFoundDescription:
      'यह QR लेबल निष्क्रिय हो सकता है या उपलब्ध नहीं है। कृपया सहायता के लिए अस्पताल की फ़ार्मेसी से संपर्क करें।',
    loadErrorTitle: 'दवा की जानकारी लोड नहीं हो सकी',
    loadErrorDescription: 'कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    retry: 'पुनः प्रयास करें',
    disclaimer:
      'यह दवा जानकारी अस्पताल फ़ार्मेसी द्वारा प्रदान की गई है। हमेशा अपने डॉक्टर या फ़ार्मासिस्ट के निर्देशों का पालन करें।',
    feedbackHeading: 'क्या यह जानकारी उपयोगी थी?',
    feedbackSubtitle:
      'आपकी प्रतिक्रिया अलमाना अस्पताल फ़ार्मेसी को रोगियों के लिए दवा निर्देश और स्पष्ट बनाने में मदद करती है।',
    feedbackRatingLabel: '1 से 5 स्टार तक रेटिंग चुनें',
    feedbackStarLabel: (star) => `5 में से ${star} स्टार`,
    feedbackRatingDescriptions: [
      'स्पष्ट नहीं',
      'सुधार की आवश्यकता',
      'उपयोगी',
      'बहुत स्पष्ट',
      'अत्यंत उपयोगी',
    ],
    feedbackCommentLabel: 'लिखित टिप्पणी (वैकल्पिक)',
    feedbackCommentPlaceholder:
      'निर्देशों को और बेहतर बनाने के लिए कोई सुझाव लिखें…',
    feedbackSubmitButton: 'प्रतिक्रिया भेजें',
    feedbackSubmittingButton: 'भेजा जा रहा है…',
    feedbackRatingRequired: 'कृपया भेजने से पहले स्टार रेटिंग चुनें।',
    feedbackCommentTooLong: 'टिप्पणी 1000 अक्षरों से अधिक नहीं होनी चाहिए।',
    feedbackCommentInvalid: 'कृपया बिना HTML या स्क्रिप्ट के सामान्य पाठ लिखें।',
    feedbackSubmitError:
      'अभी आपकी प्रतिक्रिया नहीं भेजी जा सकी। कृपया पुनः प्रयास करें।',
    feedbackRateLimited:
      'हाल ही में कई प्रतिक्रियाएँ भेजी गई हैं। कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    feedbackSuccessTitle: 'आपकी प्रतिक्रिया के लिए धन्यवाद',
    feedbackSuccessDesc:
      'आपकी प्रतिक्रिया अलमाना अस्पताल फ़ार्मेसी टीम के पास सुरक्षित सहेज ली गई है।',
    googleReviewTitle: 'Google Maps पर सार्वजनिक समीक्षा साझा करें',
    googleReviewHint:
      'ऊपर दी गई प्रतिक्रिया हमारी फ़ार्मेसी टीम के पास रहती है। यदि आप सार्वजनिक समीक्षा लिखना चाहते हैं, तो सीधे Google Maps पर साझा कर सकते हैं।',
    googleReviewButton: 'Google Maps पर अपनी समीक्षा साझा करें',
  },
};
