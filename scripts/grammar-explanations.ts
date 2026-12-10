/**
 * Hand-drafted grammar-point explanations.
 *
 * Static content only: no runtime LLM calls. Keys are the normalized point
 * keys produced by scripts/import-content.ts (lowercased, punctuation
 * stripped). Every explanation is stored with provenance "draft" so the UI can
 * say it is drafted and open to community review.
 *
 * The sentence bank currently yields 44 points with at least two sentences, so
 * all 44 are covered here. Points outside this map render the honest gap.
 */
export const grammarExplanations: Record<string, string> = {
  把字句:
    "The 把 construction moves a definite object in front of the verb to say what happens to it: 我把被子放在床上了. Use it when the result or disposal of a specific object matters; plain descriptions can keep the usual object-after-verb order.",
  被字句:
    "被 marks the passive, making the subject the receiver of the action: 他的成绩被大家认可了. Use it when the doer is unknown, unimportant, or introduced after 被; the agent can be omitted entirely.",
  就: "就 often means 'only' or 'right after', tightening the scope of the clause before it: 别人都来了，就他没来. It can also mark immediacy or a natural consequence, so read the surrounding clause rather than the word alone.",
  够: "够 means 'enough' or 'sufficient' and normally follows the noun it limits: 座位不够了. 够了 means 'that's enough', while 不够 means 'not enough'; before an adjective in casual speech it can also mean 'quite'.",
  一下儿:
    "一下儿 softens a request or describes a brief action: 我来介绍一下. Put it after a verb to mean 'a little' or 'briefly', which makes imperatives sound friendlier.",
  一会儿:
    "一会儿 means 'a little while' and works as a duration after a verb (休息一会儿) or as a future point ('in a bit'): 一会儿见. Keep it distinct from 一下儿, which is one brief action.",
  一样: "一样 means 'the same' and pairs with 和/跟…一样 or stands alone: 这个和那个一样. Use 不一样 for 'different', and 像…一样 for 'like ...'.",
  中间:
    "中间 is the physical or abstract middle: 房间中间, 路口的中间. Use it for a point between two things; with a group it can also mean 'among them'.",
  什么: "什么 is the general 'what' question word: 你叫什么名字？ It also forms 什么…都/也 ('nothing/anything') and 为什么 ('why'), so its meaning depends on the frame around it.",
  回家: "回家 is a fixed verb-object phrase meaning 'go home': 他送我回家. Because 家 is already built in, say 回家 rather than 回去家; use 回 + place for other destinations.",
  块: "块 is the everyday measure word for money ('yuan') and for chunks: 一百块钱. In speech it replaces 元; as a measure word it also counts pieces such as 一块蛋糕.",
  外边:
    "外边 means 'outside' or 'out there': 外边下雨了. Use it for the area beyond a boundary; 外面 is interchangeable, and 外边 can also mean 'outside one's circle'.",
  岁: "岁 counts years of age and follows the number directly: 我今年二十岁. Do not use 年 for age; 几岁 asks a child's age, while 多大 is the general polite question.",
  常: "常 (often 常常) means 'often' or 'frequently' and goes before the verb: 我常去那个商店. 不常 means 'not often', and bare 常 is more written than spoken.",
  想: "想 before a verb means 'want to': 我想睡觉. It also means 'think' or 'miss' (想你), so a following verb versus a person decides the sense.",
  次: "次 is the measure word for occurrences: 第二次, 这次考试. Put it after a number or 这/那; 遍 counts a full run-through, so 两次 and 两遍 are not always interchangeable.",
  歌: "歌 means 'song' and takes 首 as its measure word: 这首歌很好听. 唱歌 is the verb-object 'sing', and 歌手 is a singer.",
  着: "着 attaches to a verb to mark an ongoing state or accompanying action: 他笑着看我. Use it for a background state (站着, 拿着) rather than a completed event; 正在 marks an action in progress.",
  行: "行 is casual 'okay' or 'will do': 行，我们走吧. It also means 'to be capable' (语言要多练才行), so tone and context separate agreement from a comment on ability.",
  见面:
    "见面 is a verb-object phrase meaning 'meet': 我们在这个地点见面. Because it already contains 面, do not say 见面他; use 跟他见面 or 见到他.",
  谁: "谁 is 'who' and also 'whose' before 的: 这是谁的书？ In patterns such as 谁都可以 it becomes indefinite ('anyone'), so the surrounding structure matters.",
  跑: "跑 means 'run': 小朋友在外边跑. It also covers running errands in compounds (跑步, 跑腿); use 走 for walking.",
  马上:
    "马上 means 'right away' or 'in a moment': 我马上来. It goes before the verb and signals immediate future; 立刻 is more formal and slightly stronger.",
  亮: "亮 describes brightness or a light being on: 灯亮了, 房间很亮. Use 亮着 for a state that continues, and 天亮 for dawn.",
  出现:
    "出现 means 'appear' or 'emerge': 天上出现了很多星星. It is intransitive, so the thing appearing is the subject; no object is needed.",
  卡: "卡 means 'card' (bank card, ID, SIM) and is also a verb for getting stuck: 我的卡不能用了. The measure word is 张; context decides card versus jam.",
  变: "变 means 'change' and often takes a result complement: 天气变冷了, 心情变好. Use 变成 for 'turn into' a different thing; 变 alone stresses the shift itself.",
  可爱:
    "可爱 means 'cute' or 'lovable': 多么可爱的孩子啊！ Use it for people, animals, and endearing things; it is warmer and stronger than 好看.",
  味道:
    "味道 is 'taste' or 'smell': 这个菜味道不错. Pair it with 好/不错/怪; it also extends metaphorically to a person's or book's 'feel'.",
  墙: "墙 is a wall: 别靠墙站着. Use 墙上 for 'on the wall' and 墙边 for 'by the wall'; the measure word is 面.",
  好像:
    "好像 means 'seems' or 'looks like': 他好像不太高兴. Put it before the clause it hedges; 好像…一样 means 'as if', and the word softens a statement rather than asserting it.",
  就要:
    "就要 marks something about to happen: 天就要黑了. It often pairs with 了 and a time expression; 快要 is similar, but 就要 can take a specific future time.",
  年轻:
    "年轻 means 'young' in age or outlook: 她是一位年轻的教师. Use it for people; for things, 新 or 现代 is more natural, and 年轻 can also compliment energy.",
  当: "当 means 'serve as' or 'become' a role: 想当科学家. It takes a profession or role as its object; 当…的时候 is a separate pattern meaning 'when'.",
  挺: "挺 means 'quite' or 'rather' in casual speech: 这个电影挺好看的. It usually pairs with 的 and softens praise; 很 is neutral, while 挺 is more conversational.",
  更: "更 marks a comparison meaning 'even more': 今天比昨天更冷. Use it when two things are compared; 最 is the superlative, as in 更好 versus 最好.",
  检查:
    "检查 means 'check' or 'examine': 考试的时候要认真检查. It works for inspections, medical exams, and reviewing work; 查 is shorter and more informal.",
  河: "河 is a river: 我们坐船过河. Use 过河 for crossing to the other side; 河边/河里 locate something by or in the river, and the measure word is 条.",
  海边:
    "海边 means 'seaside' or 'by the sea': 上周我去了海边. It is a place noun, so 在海边/去海边 works; 海滩 is the beach itself, while 海边 is the general shore area.",
  然后:
    "然后 means 'then' and sequences events: 我先洗澡，然后睡觉. It follows the first step and introduces the next; 以后 is 'after' in a looser time sense.",
  爬山:
    "爬山 literally means 'climb a mountain' and is the everyday phrase for 'go hiking': 秋天是爬山的好时候. It is a verb-object phrase, so 去爬山 is common; 登山 is the formal equivalent.",
  让: "让 means 'let' or 'make' someone do something: 妈妈让我早点儿回家. It takes a person plus a verb; 让 also means 'allow', so context separates permission from causation.",
  过去:
    "过去 means 'over there' when motion is involved (喊我过去) and 'the past' or 'pass' when time is involved: 事情已经过去了. The verb and context decide between direction and time.",
  遍: "遍 counts a complete run-through: 读了两遍, 再讲一遍. Use it when an action is done from start to finish; 次 counts occurrences, which may be partial.",
};
