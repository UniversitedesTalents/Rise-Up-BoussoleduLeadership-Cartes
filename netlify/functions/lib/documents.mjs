import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {existsSync, readFileSync} from 'node:fs';
import {certificateCopy} from '../../../site/assets/awards.mjs';

export async function makeWorkbook(rows, lang) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Participants');
  const headers = lang === 'en'
    ? ['First name','Last name','Job family','Resort','Unlocked cards']
    : ['Prénom','Nom','Famille de métiers','Resort','Cartes débloquées'];
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow([row.first, row.last, row.family, row.resort ?? '', Number(row.cards)]);
  sheet.columns.forEach((column, i) => { column.width = [23,23,36,31,20][i]; });
  sheet.views = [{state:'frozen',ySplit:1}];
  sheet.autoFilter = {from:'A1',to:'E1'};
  sheet.getRow(1).font = {bold:true,color:{argb:'FFFFFFFF'}};
  sheet.getRow(1).fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF1E2346'}};
  return book.xlsx.writeBuffer();
}

export async function makeCertificate(album, index, lang) {
  const doc = new PDFDocument({size:'A4',layout:'landscape',margin:0,info:{Title:'Rise Up – ' + certificateCopy(index, lang).heading}});
  const result = new Promise((resolve,reject) => {
    const buffers = [];
    doc.on('data', chunk => buffers.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(buffers)));
    doc.once('error', reject);
  });
  const localAssets = new URL('./fonts/', import.meta.url);
  const assetFolder = existsSync(localAssets) ? localAssets : new URL('./lib/fonts/', import.meta.url);
  const asset = name => readFileSync(new URL(name, assetFolder));
  doc.registerFont('Newsreader',asset('newsreader.woff'));
  doc.registerFont('NewsreaderBoldItalic',asset('newsreader-bold-italic.woff'));
  doc.registerFont('Inter',asset('inter.woff'));
  const {width:w,height:h} = doc.page;
  const copy = certificateCopy(index,lang);
  const center = (value,y,font,size,color='#1E2346') =>
    doc.font(font).fontSize(size).fillColor(color).text(value,86,y,{width:w-172,align:'center',lineGap:4});
  doc.rect(0,0,w,h).fill('#F4EDEA');
  doc.rect(29,29,w-58,h-58).lineWidth(2).stroke('#1E2346');
  doc.rect(38,38,w-76,h-76).lineWidth(.8).stroke('#9D432C');
  doc.circle(w/2,76,15).fill('#1E2346');
  doc.image(asset('trident.png'),w/2-9,67,{fit:[18,18],align:'center',valign:'center'});
  center('Rise Up',102,'NewsreaderBoldItalic',34);
  center(copy.label,145,'Inter',12,'#9D432C');
  center(copy.heading,180,'Newsreader',35);
  center(copy.intro,255,'Inter',13);
  center(album.first + ' ' + album.last,282,'NewsreaderBoldItalic',26);
  center(copy.body,366,'Inter',13);
  center('The UdT Team',500,'NewsreaderBoldItalic',22);
  doc.end();
  return result;
}
