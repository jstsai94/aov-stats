// 配色取自遊戲內「玩家資料」介面：靛紫底、淡紫字、香檳金重點、方正邊角
module.exports = {
  darkMode: 'class',
  content: ['./index.html'],
  theme: {
    extend: {
      fontFamily: { sans: ['Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', 'sans-serif'] },
      colors: {
        slate: { 950: '#1E1E45', 900: '#252653', 800: '#3B3E75', 700: '#50558F', 600: '#7B83BC', 500: '#8E97CC', 400: '#A9B2E3', 300: '#C2C9F0', 200: '#D8DDF8', 100: '#E9ECFD' },
        gold: { 200: '#F6E6B8', 300: '#E9CF92', 400: '#D9B96F', 500: '#B8924A' }
      },
      borderRadius: { lg: '2px', xl: '3px', '2xl': '4px' }
    }
  }
};
