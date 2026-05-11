import { GoogleGenAI } from "@google/genai";

export async function getAIAnalysis(projectData: any) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return "يرجى تهيئة مفتاح API الخاص بجيمناي للحصول على التحليلات.";
    }

    const ai = new GoogleGenAI({ apiKey });
    
    const prompt = `
      أنت خبير في التطوير العقاري والهندسة المعمارية الاستشارية. 
      قم بتحليل البيانات التالية لمشروع تطوير عقاري وقدم نصائح استراتيجية دقيقة ومختصرة (3-4 نقاط) باللغة العربية حول:
      1. كفاءة استغلال الأرض وعامل الاستثمار.
      2. الجدوى الاقتصادية، تكلفة المتر المربع وهامش الربح المتوقع.
      3. توزيع الوحدات السكنية (كبير، متوسط، صغير) ومدى ملاءمتها للسوق.
      4. أي مخاطر عمرانية أو مالية تحتاج للاهتمام.

      بيانات المشروع الحالية:
      - اسم المشروع: ${projectData.name}
      - مساحة الأرض: ${projectData.state.landArea} م²
      - عامل الاستثمار: ${projectData.state.investmentFactor.toFixed(2)}
      - إجمالي الوحدات: ${projectData.results.totalUnits} شقة
      - كلفة المتر المربع (Built): ${Math.round(projectData.results.calculatedCostPerMeter)} $
      - صافي الربح المتوقع: ${Math.round(projectData.results.netProfit)} $
      - نسبة العائد على الاستثمار (ROI): ${projectData.state.profitMargin}%
      - نسبة إشغال الأرض (Coverage): ${projectData.results.coverageRatio.toFixed(1)}%
      
      توزيع استخدامات الأرض:
      - سكني: ${projectData.state.landUseMix.residential}%
      - تجاري: ${projectData.state.landUseMix.commercial}%
      - فيلات: ${projectData.state.landUseMix.villas}%
      - مختلط: ${projectData.state.landUseMix.mixed}%
      
      نظام النماذج السكنية:
      ${projectData.state.apartmentMode === 'manual' 
        ? `نماذج يدوية مخصصة: ${projectData.state.apartmentModels.map((m: any) => `${m.name} (${m.area}m2, ${m.ratio}%)`).join(', ')}` 
        : `توزيع خوارزمي تلقائي`}

      اجعل الرد بصيغة "المستشار الذكي" بمظهر احترافي جداً واستخدم رموز تعبيرية (Emojis) مناسبة لكل فقرة.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });

    return response.text;
  } catch (error) {
    console.error("Gemini AI Error:", error);
    return "عذراً، حدث خطأ أثناء جلب التحليل الذكي.";
  }
}
