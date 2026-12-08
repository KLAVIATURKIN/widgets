(() => {
  'use strict';
  const opt=o=>Object.entries(o).map(([value,name])=>({name,value}));
  const s=(id,name,type,options)=>({id,name,type,options});
  const groups=[
    ['Слои','Три независимых канала',true,[s('glow','Свечение по краям','check'),s('dim','Затемнение сцены','check'),s('card','Карточка и мини-плашка','check')]],
    ['Композиция','Общий стиль и пропорции трёх форм',false,[
      s('layout','Компоновка','select',opt({full:'Полноразмерная',compact:'Компактная'})),
      s('skin','Стиль оформления','select',opt({studio:'Studio',reference:'Reference',orbit:'Low Orbit'})),
      s('cardWidth','Ширина полной карточки, % кадра','range'),s('qrWidth','Ширина портрета QR, % кадра','range'),
      s('qrRadius','Радиус углов QR-карточки, px','range'),s('tailRadius','Радиус углов плашки, px','range')]],
    ['Типографика','Семейство, размер и доступные начертания',true,[
      s('typography','Семейство шрифта','select',opt({barlow:'Barlow · встроен',open:'Open Sans · встроен',system:'Системный',compact:'Компактный',local:'Установленный на компьютере'})),
      s('nickSize','Размер ника, %','range'),s('heroSize','Размер основного текста, %','range'),s('metaSize','Размер подписей, %','range')]],
    ['Точный размер текста','По одному ползунку для каждой надписи',false,[
      s('qrNickSize','Ник на QR-карточке, %','range'),s('tailNickSize','Ник в мини-плашке, %','range'),
      s('eyebrowSize','Служебная строка над числом: Raiding with и др., %','range'),
      s('countSize','Число события, %','range'),s('detailSize','Описание рядом с числом, %','range'),
      s('statLabelSize','Подписи статистики, %','range'),s('statValueSize','Значения статистики, %','range'),
      s('qrLinkSize','Адрес под QR, %','range'),s('tailDetailSize','Описание в плашке, %','range'),
      s('kindSize','Название события в шапке, %','range'),s('handleSize','Строка @login, %','range'),
      s('serialSize','Номер сигнала, %','range'),s('brandSize','Подпись AFTERIMAGE, %','range'),
      s('phaseSize','Название этапа, %','range'),s('initialSize','Инициалы на аватаре и в QR, %','range'),
]],
    ['Периметр','Мягкость, глубина и анимация света',false,[
      s('edgeTint','Цвет свечения по типу события','check'),s('glowColor','Цвет периметра вручную','color'),s('glowLevel','Яркость','range'),
      s('edgeProfile','Распределение света','select',opt({field:'Ровный свет по периметру',corners:'Акцент в противоположных углах',diagonal:'Наклонный акцент'})),
      s('edgeSpread','Ширина поля, %','range'),s('edgeFeather','Спад света внутрь кадра','range'),s('edgeCorner','Интенсивность угловых бликов','range'),s('glowDust','Контраст точек по краю','range'),s('edgeSparks','Радиальная вспышка штрихов','check'),s('burstDelay','Задержка вспышки, с','range'),s('edgeBlur','Мягкость ореола','range'),s('edgeContour','Яркость тонкой линии','range'),
      s('edgeEnter','Появление','select',opt({ribbon:'Световая волна',bloom:'Мягкое расцветание',corners:'Раскрытие от углов',fade:'Простой fade'})),
      s('edgeAttack','Появление, с','range'),s('edgeHold','Удержание, с','range'),s('edgeRelease','Затухание, с','range'),
      s('glowMotion','Движение после появления','select',opt({sweep:'Бегущий свет',pulse:'Пульсация',still:'Без движения'})),
      s('edgeSpeed','Цикл движения, с','range'),s('particles','Частицы по краям','check'),s('quietQR','Гасить рамку к QR или плашке','check')]],
    ['Затемнение','Цвет и плотность слоя',false,[s('dimColor','Цвет затемнения','color'),s('dimLevel','Плотность затемнения','range')]],
    ['Стекло карточки','Поверхность, обводка и цвет текста',false,[
      s('tint','Акцент карточки по типу события','check'),s('accent','Акцент карточки вручную','color'),s('surface','Цвет поверхности','color'),
      s('glass','Плотность стекла','range'),s('lineColor','Цвет обводки','color'),s('lineWidth','Толщина обводки, px','range'),s('radius','Скругление углов, px','range'),
      s('numberColor','Цвет счётчика','color'),s('detailColor','Цвет описания события','color'),s('statsColor','Цвет значений статистики','color'),s('metaColor','Цвет подписей и адреса профиля','color')]],
    ['Бегущая полоска по канту','Отдельно от фонового ореола и диагонального блика',true,[
      s('runner','Бегущая полоска','check'),s('runnerStyle','Форма полоски','select',opt({solid:'Ровная',feather:'Плавно затухает на концах'})),s('runnerSource','Источник цвета полоски','select',opt({event:'Акцент события',nick:'Цвет ника',manual:'Свой цвет'})),
      s('runnerColor','Свой цвет полоски','color'),s('runnerLevel','Яркость полоски','range'),s('runnerWidth','Толщина полоски, px','range'),
      s('runnerLength','Длина полоски, % периметра','range'),s('runnerSoft','Мягкость краёв полоски','range'),s('runnerSpeed','Время одного круга, с','range'),s('runnerReverse','Обратное направление','check')]],
    ['Иконки событий','Семь своих циклов и пять уровней Bits',true,[
      s('iconMode','Режим иконок по умолчанию','select',opt({loop:'Плавный цикл',still:'Статичные',off:'Скрыть'})),
      s('iconStages','Где показывать иконки','select',opt({cards:'Вход, событие и плашка',story:'Только подробная карточка'})),s('iconScale','Размер иконок, %','range'),s('iconCycle','Период цикла, с','range'),
      s('cheerArt','Анимация Bits','select',opt({twitch:'Оригинальные Cheermotes Twitch',vector:'Локальный SVG · без сети'})),
      s('cheerTierMode','Палитра локального Cheer','select',opt({twitch:'Цвет уровня Bits',event:'Акцент события'}))]],
    ['Свечение карточки и имени','Мягкая аура, движущийся блик и Twitch-цвет',false,[
      s('haloSource','Откуда брать цвет ореола','select',opt({accent:'Акцент карточки',nick:'Цвет имени',manual:'Ручной цвет'})),
      s('haloColor','Цвет ореола вручную','color'),s('halo','Яркость ореола','range'),s('haloSpread','Размах ореола','range'),s('haloBlur','Мягкость ореола карточки','range'),
      s('cardMotion','Движение по контуру','select',opt({orbit:'По орбите',pulse:'Пульсация',still:'Без движения'})),s('haloSpeed','Цикл контура, с','range'),s('haloTrail','Яркость движущейся линии','range'),
      s('cardBezel','Толщина светового контура, px','range'),s('flowWidth','Длина блика вдоль линии, °','range'),s('flowSoft','Мягкость света по контуру','range'),s('flowShimmer','Мягкий свет внутри канта','check'),
      s('shine','Диагональный блик на стекле','check'),s('shineColor','Цвет блика','color'),s('shineLevel','Интенсивность блика','range'),s('shineSpeed','Период блика, с','range'),
      s('nickMode','Источник цвета никнейма','select',opt({twitch:'Цвет Twitch, если пришёл',accent:'Акцент карточки',manual:'Ручной цвет'})),s('nickColor','Цвет никнейма вручную','color'),
      s('nickLift','Осветление тёмного ника, %','range'),s('nickGlow','Свечение никнейма','check'),s('nickGlowMode','Режим свечения ника','select',opt({steady:'Постоянное',pulse:'Мягкая пульсация'})),
      s('nickGlowSource','Цвет свечения ника','select',opt({nick:'Цвет ника',event:'Акцент события',manual:'Свой цвет'})),s('nickGlowColor','Свой цвет свечения ника','color'),
      s('nickGlowSpeed','Период пульсации ника, с','range'),s('nickGlowLevel','Яркость свечения имени','range'),s('nickGlowBlur','Мягкость свечения имени','range')]],
    ['Свет у ника и перелив текста','Подсветка корпуса и проход блика по буквам',true,[
      s('cornerGlow','Подсветка под аватаром и ником','check'),s('cornerGlowSide','Верхний угол','select',opt({left:'Левый · у аватара',right:'Правый'})),
      s('cornerGlowSource','Источник цвета угла','select',opt({event:'Акцент события',nick:'Цвет ника',manual:'Свой цвет'})),
      s('cornerGlowColor','Свой цвет угла','color'),s('cornerGlowLevel','Сила подсветки угла','range'),s('cornerGlowSize','Радиус подсветки угла','range'),
      s('nickShine','Диагональная полоска по буквам','check'),s('nickShineSource','Источник цвета полоски','select',opt({manual:'Свой цвет',event:'Акцент события',nick:'Цвет ника'})),
      s('nickShineColor','Свой цвет полоски на нике','color'),s('nickShineLevel','Яркость перелива','range'),s('nickShineSpeed','Период перелива, с','range')]],
    ['QR и центр','Рисунок модулей, палитра и эмблема',false,[
      s('qrDensity','Плотность модулей','select',opt({standard:'Стандартная',compact:'Меньше модулей',minimal:'Минимум (лучше без центра)'})),
      s('qrScale','Размер самого QR, %','range'),
      s('qrFit','Ширина QR-карточки','select',opt({content:'По размеру кода и полям',manual:'Задать ширину вручную'})),
      s('qrPadX','Боковые поля QR-карточки, px при 1080p','range'),
      s('qrPadTop','Поле над ником, px при 1080p','range'),s('qrPadBottom','Поле под ссылкой, px при 1080p','range'),
      s('qrGap','Зазор между ником, QR и ссылкой, px при 1080p','range'),
      s('qrStyle','Рисунок QR','select',opt({dots:'Точки',rounded:'Скруглённые модули',classic:'Квадраты'})),
      s('qrReveal','Появление QR','select',opt({scan:'Сканирование сверху',iris:'От центра',soft:'Мягкое проявление'})),
      s('qrExit','Исчезновение QR','select',opt({match:'Обратная анимация появления',scan:'Обратное сканирование',iris:'Сжатие к центру',soft:'Мягкое затухание'})),
      s('qrScanTime','Длительность скана, с (0 = авто)','range'),s('qrClosePart','Доля перехода на закрытие QR, %','range'),
      s('qrTheme','Палитра QR','select',opt({tinted:'Оттенок события',light:'Светлая',dark:'Тёмная (инверсия)',manual:'Свои цвета'})),
      s('qrInk','Цвет рисунка вручную','color'),s('qrPaper','Цвет подложки вручную','color'),
      s('qrRing','Внешняя световая рамка','check'),s('qrTrim','Цвет рамки','color'),
      s('qrCenter','Что поставить в центр','select',opt({avatar:'Аватар пользователя',initials:'Инициалы',symbol:'Символ события',logo:'Свой логотип',none:'Ничего'})),
      s('qrLogo','Файл логотипа в assets/','text')]],
    ['Положение мини-плашки','Якорь, смещение и отдельная палитра',false,[
      s('anchor','Якорь карточки','select',opt({'top-left':'Сверху слева',top:'Сверху по центру','top-right':'Сверху справа',left:'Слева',center:'По центру',right:'Справа','bottom-left':'Снизу слева',bottom:'Снизу по центру','bottom-right':'Снизу справа'})),
      s('offsetX','Смещение X, % кадра','range'),s('offsetY','Смещение Y, % кадра','range'),s('scale','Размер карточки, %','range'),
      s('tailAnchor','Мини-плашка','select',opt({top:'Сверху по центру','top-left':'Сверху слева','top-right':'Сверху справа',same:'Там же, где карточка',bottom:'Снизу по центру'})),
      s('tailOffset','Отступ плашки сверху, %','range'),s('tailSize','Масштаб плашки, %','range'),s('tailCarry','Удерживать до нового события, если плашка последняя в показе','check'),
      s('tailAuto','Брать общие стекло и обводку','check'),s('tailSurface','Цвет стекла плашки','color'),s('tailBorder','Цвет обводки плашки','color'),s('tailText','Цвет имени в плашке','color'),
      s('lang','Язык алертов','select',opt({ru:'Русский',en:'English'}))]]
  ];
  const motion=[
    s('enter','Как появляется первая карточка','select',opt({rise:'Мягкий подъём',slide:'Сдвиг',zoom:'Мягкое приближение'})),
    s('transitionStyle','Как карточки сменяют друг друга','select',opt({silk:'Единый корпус (Silk)',morph:'Морфинг v2',dissolve:'Растворение',slide:'Плавный сдвиг'})),
    s('motionEase','Кривая движения','select',opt({silk:'Мягкий разгон и торможение',float:'Неспешное скольжение',linear:'Равномерная'})),
    s('elementMotion','Анимировать детали карточки отдельно','check'),s('elementSpeed','Скорость появления деталей, %','range'),
    s('contentDelay','Пауза перед появлением текста, %','range'),s('entrySize','Размер в начале входа, %','range'),
    s('lift','Высота подъёма на входе, % кадра','range'),s('speed','Общая скорость, %','range'),
    s('exitTime','Как долго исчезает последняя карточка, с','range'),s('queueGap','Пауза между уведомлениями, с','range'),
    s('dimSolo','Длительность без карточек, с','range')
  ];
  window.AFFields={groups,motion};
})();
