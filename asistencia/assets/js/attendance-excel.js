'use strict';

function attendanceWorkbook(xlsx, columns, rows, desde, hasta, empleado) {
    const utils=xlsx.utils;
    const sheet=utils.aoa_to_sheet([
        ['TULED  ·  Reporte de asistencia'],
        ['Periodo del '+desde+' al '+hasta],
        [empleado+'  ·  '+rows.length+' registros'],
        columns,
        ...rows
    ]);
    const lastColumn=columns.length-1;
    const lastRow=rows.length+3;
    sheet['!merges']=[0,1,2].map(row=>({s:{r:row,c:0},e:{r:row,c:lastColumn}}));
    sheet['!cols']=[{wch:39},{wch:22},{wch:25},{wch:31},{wch:24}];
    sheet['!rows']=[{hpt:34},{hpt:24},{hpt:24},{hpt:28}];
    sheet['!autofilter']={ref:utils.encode_range({s:{r:3,c:0},e:{r:lastRow,c:lastColumn}})};

    const formats=[
        {background:'FF06452F',text:'FFFFFFFF',size:21,bold:true},
        {background:'FFE3F2E9',text:'FF06452F',size:11,bold:true},
        {background:'FFF0F8F3',text:'FF245543',size:11},
        {background:'FF087554',text:'FFFFFFFF',size:11,bold:true},
        {background:'FFFFFFFF',text:'FF173C2C',size:11},
        {background:'FFF0F8F3',text:'FF173C2C',size:11}
    ].map(({background,text,size,bold})=>({
        fill:{patternType:'solid',fgColor:{rgb:background}},
        font:{name:'Calibri',sz:size,color:{rgb:text},bold},
        alignment:{vertical:'center'}
    }));

    for(let row=0;row<=lastRow;row++){
        const style=formats[row<4?row:4+row%2];
        for(let col=0;col<=lastColumn;col++){
            const address=utils.encode_cell({r:row,c:col});
            sheet[address]??={t:'s',v:''};
            sheet[address].s=style;
            if(row>=4&&(col===1||col===3)){
                const cell=sheet[address];
                const val=String(cell.v).replace(' ','T')+(col===1?'T00:00':'');
                const utc=Date.parse(val+'Z');
                if(Number.isFinite(utc)){
                    cell.t='n';
                    cell.v=utc/86400000+25569;
                    cell.s={...style,numFmt:col===1?'dd/mm/yyyy':'dd/mm/yyyy hh:mm'};
                }
            }
        }
    }
    const book=utils.book_new();
    utils.book_append_sheet(book,sheet,'Asistencias');
    return book;
}
