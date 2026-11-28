'use strict';

/* ============================================================
   轻记 · 数据字典
   食物营养值均为「每 100 克 / 100 毫升」的近似值，
   来源于常见中国食物成分数据，仅用于日常估算。
   ============================================================ */

const FOOD_CATEGORIES = ['全部', '常吃', '主食', '蛋白质', '乳制品', '蔬菜', '水果', '饮品', '零食', '其他'];

const FOODS = [
  /* 主食 */
  { id: 'rice', name: '米饭', cat: '主食', kcal: 116, p: 2.6, c: 25.9, f: 0.3, serving: '1 碗', servingGrams: 150 },
  { id: 'brown-rice', name: '糙米饭', cat: '主食', kcal: 111, p: 2.6, c: 23.0, f: 0.9, serving: '1 碗', servingGrams: 150 },
  { id: 'mantou', name: '馒头', cat: '主食', kcal: 223, p: 7.0, c: 47.0, f: 1.1, serving: '1 个', servingGrams: 100 },
  { id: 'whole-bread', name: '全麦面包', cat: '主食', kcal: 246, p: 9.0, c: 46.0, f: 3.4, serving: '1 片', servingGrams: 35 },
  { id: 'oats', name: '燕麦片（干）', cat: '主食', kcal: 377, p: 13.2, c: 66.2, f: 6.7, serving: '1 份', servingGrams: 40 },
  { id: 'sweet-potato', name: '红薯', cat: '主食', kcal: 86, p: 1.6, c: 20.1, f: 0.2, serving: '1 个', servingGrams: 200 },
  { id: 'corn', name: '玉米', cat: '主食', kcal: 112, p: 4.0, c: 22.8, f: 1.2, serving: '1 根', servingGrams: 200 },
  { id: 'noodles', name: '面条（熟）', cat: '主食', kcal: 110, p: 3.5, c: 22.0, f: 0.7, serving: '1 碗', servingGrams: 200 },
  { id: 'congee', name: '白粥', cat: '主食', kcal: 46, p: 1.1, c: 9.9, f: 0.3, serving: '1 碗', servingGrams: 250 },
  { id: 'potato', name: '土豆', cat: '主食', kcal: 77, p: 2.0, c: 17.2, f: 0.1, serving: '1 个', servingGrams: 150 },
  { id: 'quinoa', name: '藜麦（熟）', cat: '主食', kcal: 120, p: 4.4, c: 21.3, f: 1.9, serving: '1 碗', servingGrams: 150 },
  { id: 'baozi', name: '肉包', cat: '主食', kcal: 227, p: 8.0, c: 30.0, f: 8.0, serving: '1 个', servingGrams: 100 },
  { id: 'dumpling', name: '水饺', cat: '主食', kcal: 198, p: 8.0, c: 25.0, f: 7.0, serving: '10 个', servingGrams: 200 },
  { id: 'fried-rice', name: '蛋炒饭', cat: '主食', kcal: 188, p: 5.6, c: 28.0, f: 6.2, serving: '1 份', servingGrams: 250 },
  { id: 'buckwheat', name: '荞麦面（熟）', cat: '主食', kcal: 120, p: 5.2, c: 24.0, f: 0.6, serving: '1 碗', servingGrams: 200 },

  /* 蛋白质 */
  { id: 'egg', name: '鸡蛋', cat: '蛋白质', kcal: 144, p: 13.3, c: 2.8, f: 8.8, serving: '1 个', servingGrams: 50 },
  { id: 'chicken-breast', name: '鸡胸肉', cat: '蛋白质', kcal: 133, p: 19.4, c: 2.5, f: 5.0, serving: '1 块', servingGrams: 120 },
  { id: 'chicken-leg', name: '鸡腿肉', cat: '蛋白质', kcal: 181, p: 16.0, c: 0.0, f: 13.0, serving: '1 个', servingGrams: 100 },
  { id: 'beef-lean', name: '瘦牛肉', cat: '蛋白质', kcal: 106, p: 20.2, c: 1.2, f: 2.3, serving: '1 份', servingGrams: 100 },
  { id: 'pork-lean', name: '瘦猪肉', cat: '蛋白质', kcal: 143, p: 20.3, c: 1.5, f: 6.2, serving: '1 份', servingGrams: 100 },
  { id: 'salmon', name: '三文鱼', cat: '蛋白质', kcal: 139, p: 17.2, c: 0.0, f: 7.8, serving: '1 份', servingGrams: 100 },
  { id: 'shrimp', name: '虾', cat: '蛋白质', kcal: 93, p: 18.6, c: 2.8, f: 0.8, serving: '1 份', servingGrams: 100 },
  { id: 'tofu', name: '豆腐', cat: '蛋白质', kcal: 82, p: 8.1, c: 4.2, f: 3.7, serving: '1 块', servingGrams: 100 },
  { id: 'tuna', name: '金枪鱼（水浸）', cat: '蛋白质', kcal: 116, p: 25.5, c: 0.0, f: 0.8, serving: '1 罐', servingGrams: 100 },
  { id: 'edamame', name: '毛豆', cat: '蛋白质', kcal: 131, p: 13.1, c: 10.5, f: 5.0, serving: '1 份', servingGrams: 100 },

  /* 乳制品 */
  { id: 'milk', name: '牛奶', cat: '乳制品', kcal: 54, p: 3.0, c: 3.4, f: 3.2, serving: '1 盒', servingGrams: 250 },
  { id: 'yogurt', name: '无糖酸奶', cat: '乳制品', kcal: 72, p: 2.5, c: 9.3, f: 2.7, serving: '1 杯', servingGrams: 150 },
  { id: 'greek-yogurt', name: '希腊酸奶', cat: '乳制品', kcal: 59, p: 10.2, c: 3.5, f: 0.4, serving: '1 杯', servingGrams: 150 },
  { id: 'soy-milk', name: '无糖豆浆', cat: '乳制品', kcal: 31, p: 3.0, c: 0.7, f: 1.6, serving: '1 杯', servingGrams: 250 },
  { id: 'cheese', name: '奶酪', cat: '乳制品', kcal: 328, p: 25.7, c: 3.5, f: 23.5, serving: '1 片', servingGrams: 20 },

  /* 蔬菜 */
  { id: 'broccoli', name: '西兰花', cat: '蔬菜', kcal: 36, p: 4.1, c: 4.3, f: 0.6, serving: '1 份', servingGrams: 150 },
  { id: 'spinach', name: '菠菜', cat: '蔬菜', kcal: 28, p: 2.6, c: 4.5, f: 0.3, serving: '1 份', servingGrams: 150 },
  { id: 'lettuce', name: '生菜', cat: '蔬菜', kcal: 15, p: 1.3, c: 2.0, f: 0.3, serving: '1 份', servingGrams: 100 },
  { id: 'tomato', name: '番茄', cat: '蔬菜', kcal: 20, p: 0.9, c: 3.9, f: 0.2, serving: '1 个', servingGrams: 150 },
  { id: 'cucumber', name: '黄瓜', cat: '蔬菜', kcal: 16, p: 0.8, c: 2.9, f: 0.2, serving: '1 根', servingGrams: 150 },
  { id: 'carrot', name: '胡萝卜', cat: '蔬菜', kcal: 41, p: 0.9, c: 9.6, f: 0.2, serving: '1 根', servingGrams: 100 },
  { id: 'mushroom', name: '蘑菇', cat: '蔬菜', kcal: 20, p: 2.7, c: 3.2, f: 0.1, serving: '1 份', servingGrams: 100 },
  { id: 'pumpkin', name: '南瓜', cat: '蔬菜', kcal: 26, p: 0.7, c: 6.5, f: 0.1, serving: '1 份', servingGrams: 150 },
  { id: 'asparagus', name: '芦笋', cat: '蔬菜', kcal: 22, p: 2.2, c: 3.9, f: 0.1, serving: '1 份', servingGrams: 100 },

  /* 水果 */
  { id: 'apple', name: '苹果', cat: '水果', kcal: 53, p: 0.4, c: 13.7, f: 0.2, serving: '1 个', servingGrams: 200 },
  { id: 'banana', name: '香蕉', cat: '水果', kcal: 93, p: 1.4, c: 22.0, f: 0.2, serving: '1 根', servingGrams: 120 },
  { id: 'blueberry', name: '蓝莓', cat: '水果', kcal: 57, p: 0.7, c: 14.5, f: 0.3, serving: '1 盒', servingGrams: 100 },
  { id: 'orange', name: '橙子', cat: '水果', kcal: 48, p: 0.8, c: 11.1, f: 0.2, serving: '1 个', servingGrams: 180 },
  { id: 'strawberry', name: '草莓', cat: '水果', kcal: 32, p: 1.0, c: 7.1, f: 0.2, serving: '1 份', servingGrams: 100 },
  { id: 'avocado', name: '牛油果', cat: '水果', kcal: 160, p: 2.0, c: 8.5, f: 14.7, serving: '半个', servingGrams: 75 },
  { id: 'watermelon', name: '西瓜', cat: '水果', kcal: 31, p: 0.5, c: 6.8, f: 0.3, serving: '1 块', servingGrams: 200 },
  { id: 'grape', name: '葡萄', cat: '水果', kcal: 69, p: 0.5, c: 18.1, f: 0.2, serving: '1 份', servingGrams: 100 },

  /* 饮品 */
  { id: 'americano', name: '美式咖啡', cat: '饮品', kcal: 2, p: 0.1, c: 0.0, f: 0.0, serving: '1 杯', servingGrams: 355 },
  { id: 'latte', name: '拿铁', cat: '饮品', kcal: 55, p: 3.0, c: 5.0, f: 2.8, serving: '1 杯', servingGrams: 355 },
  { id: 'cola', name: '可乐', cat: '饮品', kcal: 43, p: 0.0, c: 10.8, f: 0.0, serving: '1 罐', servingGrams: 330 },
  { id: 'milk-tea', name: '奶茶', cat: '饮品', kcal: 85, p: 1.0, c: 13.0, f: 3.2, serving: '1 杯', servingGrams: 500 },
  { id: 'beer', name: '啤酒', cat: '饮品', kcal: 43, p: 0.4, c: 3.6, f: 0.0, serving: '1 罐', servingGrams: 330 },
  { id: 'orange-juice', name: '橙汁', cat: '饮品', kcal: 45, p: 0.7, c: 10.4, f: 0.2, serving: '1 杯', servingGrams: 250 },

  /* 零食 */
  { id: 'nuts', name: '混合坚果', cat: '零食', kcal: 607, p: 20.0, c: 20.0, f: 54.0, serving: '1 小把', servingGrams: 25 },
  { id: 'dark-chocolate', name: '黑巧克力（70%）', cat: '零食', kcal: 546, p: 7.8, c: 45.9, f: 38.3, serving: '1 块', servingGrams: 10 },
  { id: 'chips', name: '薯片', cat: '零食', kcal: 536, p: 6.5, c: 51.0, f: 34.0, serving: '1 小包', servingGrams: 50 },
  { id: 'biscuit', name: '饼干', cat: '零食', kcal: 433, p: 7.0, c: 71.0, f: 14.0, serving: '3 块', servingGrams: 30 },
  { id: 'peanut-butter', name: '花生酱', cat: '零食', kcal: 588, p: 25.0, c: 20.0, f: 50.0, serving: '1 勺', servingGrams: 15 },
  { id: 'ice-cream', name: '冰淇淋', cat: '零食', kcal: 207, p: 3.5, c: 24.0, f: 11.0, serving: '1 球', servingGrams: 60 },

  /* 其他 */
  { id: 'olive-oil', name: '橄榄油', cat: '其他', kcal: 899, p: 0.0, c: 0.0, f: 99.9, serving: '1 勺', servingGrams: 10 },
  { id: 'honey', name: '蜂蜜', cat: '其他', kcal: 321, p: 0.4, c: 79.5, f: 1.9, serving: '1 勺', servingGrams: 15 },
  { id: 'sugar', name: '白砂糖', cat: '其他', kcal: 400, p: 0.0, c: 99.9, f: 0.0, serving: '1 勺', servingGrams: 10 }
];

const MEALS = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '加餐' }
];

const EXERCISES = [
  { id: 'walk', name: '步行', met: 3.5 },
  { id: 'brisk', name: '快走', met: 4.3 },
  { id: 'run', name: '跑步', met: 9.0 },
  { id: 'cycle', name: '骑行', met: 6.8 },
  { id: 'swim', name: '游泳', met: 7.0 },
  { id: 'jump-rope', name: '跳绳', met: 11.0 },
  { id: 'strength', name: '力量训练', met: 5.0 },
  { id: 'hiit', name: 'HIIT', met: 8.0 },
  { id: 'yoga', name: '瑜伽', met: 2.5 },
  { id: 'pilates', name: '普拉提', met: 3.0 },
  { id: 'badminton', name: '羽毛球', met: 5.5 },
  { id: 'basketball', name: '篮球', met: 6.5 },
  { id: 'dance', name: '跳舞', met: 6.0 },
  { id: 'stairs', name: '爬楼梯', met: 8.0 },
  { id: 'housework', name: '家务', met: 3.3 },
  { id: 'other', name: '其他', met: 4.0 }
];

const ACTIVITIES = [
  { id: 'sedentary', label: '久坐少动', desc: '办公室工作，几乎不运动', factor: 1.2 },
  { id: 'light', label: '轻度活动', desc: '每周运动 1–3 次', factor: 1.375 },
  { id: 'moderate', label: '中度活动', desc: '每周运动 3–5 次', factor: 1.55 },
  { id: 'active', label: '高度活动', desc: '每周运动 6–7 次', factor: 1.725 },
  { id: 'very-active', label: '非常活跃', desc: '体力工作或每天高强度训练', factor: 1.9 }
];

const PACES = [
  { value: 0, label: '保持', desc: '不设热量缺口' },
  { value: 0.25, label: '缓慢', desc: '每周约 −0.25 kg' },
  { value: 0.5, label: '稳健', desc: '每周约 −0.5 kg' },
  { value: 0.75, label: '较快', desc: '每周约 −0.75 kg' }
];

const MOODS = [
  { id: 'good', label: '不错' },
  { id: 'ok', label: '一般' },
  { id: 'tired', label: '疲惫' },
  { id: 'stressed', label: '压力大' }
];

const SLEEP_QUALITY = [
  { value: 1, label: '较差' },
  { value: 2, label: '一般' },
  { value: 3, label: '良好' },
  { value: 4, label: '很好' }
];

const MEASURE_FIELDS = [
  { key: 'waist', label: '腰围' },
  { key: 'hip', label: '臀围' },
  { key: 'chest', label: '胸围' },
  { key: 'arm', label: '上臂围' },
  { key: 'thigh', label: '大腿围' },
  { key: 'neck', label: '颈围' }
];
