export const waterfallXml = `<cx:chartSpace xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex">
<cx:chartData><cx:data id="0">
<cx:strDim type="cat"><cx:lvl ptCount="4"><cx:pt idx="0">Start</cx:pt><cx:pt idx="1">Sales</cx:pt><cx:pt idx="2">Costs</cx:pt><cx:pt idx="3">End</cx:pt></cx:lvl></cx:strDim>
<cx:numDim type="val"><cx:lvl ptCount="4"><cx:pt idx="0">80</cx:pt><cx:pt idx="1">40</cx:pt><cx:pt idx="2">-20</cx:pt><cx:pt idx="3">100</cx:pt></cx:lvl></cx:numDim>
</cx:data></cx:chartData>
<cx:chart><cx:plotArea><cx:plotAreaRegion><cx:series layoutId="waterfall"><cx:dataId val="0"/><cx:layoutPr><cx:subtotals><cx:idx val="0"/><cx:idx val="3"/></cx:subtotals></cx:layoutPr></cx:series></cx:plotAreaRegion></cx:plotArea></cx:chart></cx:chartSpace>`;
export const levels = (xml) =>
  xml.replace(
    /<c:cat>.*?<\/c:cat>/gs,
    `<c:cat><c:multiLvlStrRef><c:multiLvlStrCache><c:ptCount val="6"/><c:lvl>${[1, 2, 3, 4, 5, 6].map((n, i) => '<c:pt idx="' + i + '"><c:v>Month ' + n + "</c:v></c:pt>").join("")}</c:lvl><c:lvl><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="3"><c:v>Q2</c:v></c:pt></c:lvl></c:multiLvlStrCache></c:multiLvlStrRef></c:cat>`,
  );
