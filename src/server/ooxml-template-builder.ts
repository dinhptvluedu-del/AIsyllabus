import JSZip from 'jszip';

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function p(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number;
    color?: string;
    align?: 'left' | 'center' | 'right' | 'both';
    spaceBefore?: number;
    spaceAfter?: number;
    keepNext?: boolean;
    pageBreakBefore?: boolean;
  },
): string {
  const sz = opts?.sizeHalfPt ?? 22; // 11pt
  const color = opts?.color ?? '1E293B';
  const jc = opts?.align ?? 'left';
  const before = opts?.spaceBefore ?? 60;
  const after = opts?.spaceAfter ?? 80;
  return `<w:p>
    <w:pPr>
      ${opts?.pageBreakBefore ? '<w:pageBreakBefore/>' : ''}
      ${opts?.keepNext ? '<w:keepNext/>' : ''}
      <w:spacing w:before="${before}" w:after="${after}" w:line="276" w:lineRule="auto"/>
      <w:jc w:val="${jc}"/>
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        ${opts?.bold ? '<w:b/>' : ''}
        ${opts?.italic ? '<w:i/>' : ''}
        <w:color w:val="${color}"/>
        <w:sz w:val="${sz}"/>
        <w:szCs w:val="${sz}"/>
      </w:rPr>
      <w:t xml:space="preserve">${xmlEscape(text)}</w:t>
    </w:r>
  </w:p>`;
}

function heading(text: string): string {
  return p(text, {
    bold: true,
    sizeHalfPt: 24,
    color: '0F2A4A',
    spaceBefore: 180,
    spaceAfter: 80,
    keepNext: true,
  });
}

function subheading(text: string): string {
  return p(text, {
    bold: true,
    sizeHalfPt: 22,
    color: '1B365D',
    spaceBefore: 120,
    spaceAfter: 60,
    keepNext: true,
  });
}

function tableCell(
  text: string,
  widthDxa: number,
  opts?: {
    bold?: boolean;
    fill?: string;
    align?: 'left' | 'center' | 'right' | 'both';
    vAlign?: 'top' | 'center' | 'bottom';
    sizeHalfPt?: number;
    color?: string;
  },
): string {
  const fillXml = opts?.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : '';
  const vAlign = opts?.vAlign ?? 'center';
  return `<w:tc>
    <w:tcPr>
      <w:tcW w:w="${widthDxa}" w:type="dxa"/>
      ${fillXml}
      <w:tcMar>
        <w:top w:w="80" w:type="dxa"/>
        <w:left w:w="110" w:type="dxa"/>
        <w:bottom w:w="80" w:type="dxa"/>
        <w:right w:w="110" w:type="dxa"/>
      </w:tcMar>
      <w:vAlign w:val="${vAlign}"/>
    </w:tcPr>
    ${p(text, {
      bold: opts?.bold,
      sizeHalfPt: opts?.sizeHalfPt ?? 20,
      color: opts?.color ?? '0F172A',
      align: opts?.align ?? 'left',
      spaceBefore: 20,
      spaceAfter: 20,
    })}
  </w:tc>`;
}

function buildTable(
  colWidths: number[],
  headers: string[],
  templateRowCells: string[],
  rowTagMarker?: string,
): string {
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  const gridCols = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const headerCells = headers
    .map((h, i) =>
      tableCell(h, colWidths[i] ?? 1500, {
        bold: true,
        fill: 'E8EEF5',
        align: 'center',
        sizeHalfPt: 20,
        color: '0F2A4A',
      }),
    )
    .join('');

  const dataCells = templateRowCells
    .map((c, i) =>
      tableCell(c, colWidths[i] ?? 1500, {
        sizeHalfPt: 20,
        align: i === 0 || c.includes('WEIGHT') || c.includes('LEVEL') ? 'center' : 'left',
      }),
    )
    .join('');

  return `<w:tbl ${rowTagMarker ? `data-template-table="${rowTagMarker}"` : ''}>
    <w:tblPr>
      <w:tblW w:w="${totalWidth}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid>${gridCols}</w:tblGrid>
    <w:tr>
      <w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>
      ${headerCells}
    </w:tr>
    <w:tr>
      <w:trPr><w:cantSplit/></w:trPr>
      ${dataCells}
    </w:tr>
  </w:tbl>`;
}

function buildKeyValueTable(rows: Array<[string, string]>): string {
  const w1 = 3200;
  const w2 = 5871;
  const trs = rows
    .map(
      ([label, placeholder]) => `<w:tr>
        <w:trPr><w:cantSplit/></w:trPr>
        ${tableCell(label, w1, { bold: true, fill: 'F8FAFC', sizeHalfPt: 20 })}
        ${tableCell(placeholder, w2, { sizeHalfPt: 20 })}
      </w:tr>`,
    )
    .join('');
  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${w1 + w2}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="64748B"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="${w1}"/><w:gridCol w:w="${w2}"/></w:tblGrid>
    ${trs}
  </w:tbl>`;
}

export async function createReferenceDocxTemplateBuffer(): Promise<Buffer> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`,
  );

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`,
  );

  zip.file(
    'word/settings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:defaultTabStop w:val="720"/>
</w:settings>`,
  );

  zip.file(
    'word/header1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="right"/></w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:i/>
        <w:color w:val="475569"/>
        <w:sz w:val="18"/>
      </w:rPr>
      <w:t xml:space="preserve">{{UNIVERSITY_NAME}} · Đề cương chi tiết học phần {{COURSE_CODE}} – {{COURSE_NAME_VI}}</w:t>
    </w:r>
  </w:p>
</w:hdr>`,
  );

  zip.file(
    'word/footer1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:color w:val="64748B"/>
        <w:sz w:val="18"/>
      </w:rPr>
      <w:t xml:space="preserve">Mẫu chuẩn ĐCCT · Năm học {{ACADEMIC_YEAR}} · Phiên bản {{SYLLABUS_VERSION}} · Trang </w:t>
    </w:r>
    <w:fldSimple w:instr="PAGE"/>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:color w:val="64748B"/>
        <w:sz w:val="18"/>
      </w:rPr>
      <w:t xml:space="preserve"> / </w:t>
    </w:r>
    <w:fldSimple w:instr="NUMPAGES"/>
  </w:p>
</w:ftr>`,
  );

  const bodyContent = [
    p('{{UNIVERSITY_NAME}}', { bold: true, sizeHalfPt: 26, color: '0F2A4A', align: 'center', spaceBefore: 0, spaceAfter: 40 }),
    p('{{FACULTY_NAME}}', { bold: true, sizeHalfPt: 24, color: '1E3A8A', align: 'center', spaceBefore: 0, spaceAfter: 120 }),
    p('ĐỀ CƯƠNG CHI TIẾT HỌC PHẦN', { bold: true, sizeHalfPt: 30, color: '0F172A', align: 'center', spaceBefore: 80, spaceAfter: 40 }),
    p('CHƯƠNG TRÌNH ĐÀO TẠO: {{PROGRAM_NAME}}', { bold: true, sizeHalfPt: 22, color: '334155', align: 'center', spaceBefore: 0, spaceAfter: 140 }),

    heading('PHẦN THÔNG TIN CHUNG'),
    buildKeyValueTable([
      ['Tên học phần (Tiếng Việt)', '{{COURSE_NAME_VI}}'],
      ['Tên học phần (Tiếng Anh)', '{{COURSE_NAME_EN}}'],
      ['Mã học phần', '{{COURSE_CODE}}'],
      ['Khoa / Viện phụ trách', '{{FACULTY_NAME}}'],
      ['Chương trình đào tạo', '{{PROGRAM_NAME}}'],
    ]),

    heading('1. THÔNG TIN VỀ HỌC PHẦN'),
    buildKeyValueTable([
      ['1.1. Số tín chỉ', '{{CREDITS_DETAIL}}'],
      ['1.2. Giờ tín chỉ / tiết hoạt động học tập', '{{HOURS_BREAKDOWN}}'],
      ['1.3. Học phần thuộc khối kiến thức', '{{KNOWLEDGE_BLOCK}}'],
      ['1.4. Học phần tiên quyết', '{{PREREQUISITES}}'],
      ['1.5. Học phần học trước', '{{COREQUISITES}}'],
      ['1.6. Học kỳ giảng dạy', '{{SEMESTER}}'],
      ['1.7. Ngôn ngữ và tài liệu giảng dạy', '{{LANGUAGE_MATERIALS}}'],
      ['1.8. Đơn vị phụ trách', '{{MANAGING_UNIT}}'],
    ]),

    heading('2. MỤC TIÊU VÀ KẾT QUẢ HỌC TẬP MONG ĐỢI'),
    subheading('2.1. Mục tiêu học phần'),
    p('{{COURSE_OBJECTIVES}}'),
    subheading('2.2. Kết quả học tập mong đợi (CELOs) và ma trận tương thích PLOs/ELOs'),
    buildTable(
      [1100, 4471, 2100, 1400],
      ['Mã CELO', 'Nội dung chuẩn đầu ra học phần', 'Miền năng lực', 'Mã PLO'],
      ['{{CELO_CODE}}', '{{CELO_DESC}}', '{{CELO_DOMAIN}}', '{{CELO_PLO}}'],
    ),
    subheading('2.3. Ma trận mức độ đóng góp của học phần cho chuẩn đầu ra chương trình đào tạo (I / P / M)'),
    buildTable(
      [2500, 3571, 3000],
      ['Mã CELO', 'Mã PLO tương ứng', 'Mức độ đóng góp (I/P/M)'],
      ['{{MAT_CELO}}', '{{MAT_PLO}}', '{{MAT_LEVEL}}'],
    ),

    heading('3. MÔ TẢ VẮN TẮT NỘI DUNG HỌC PHẦN'),
    p('{{BRIEF_DESCRIPTION}}', { align: 'both' }),

    heading('4. PHƯƠNG PHÁP GIẢNG DẠY VÀ HỌC TẬP'),
    subheading('4.1. Phương pháp giảng dạy'),
    buildTable(
      [2500, 4871, 1700],
      ['Phương pháp giảng dạy', 'Mô tả cách thức triển khai', 'CELO liên quan'],
      ['{{TM_NAME}}', '{{TM_DESC}}', '{{TM_CELO}}'],
    ),
    subheading('4.2. Phương pháp học tập'),
    buildTable(
      [3000, 6071],
      ['Phương pháp học tập', 'Hướng dẫn thực hiện đối với sinh viên'],
      ['{{LM_NAME}}', '{{LM_DESC}}'],
    ),

    heading('5. NHIỆM VỤ CỦA SINH VIÊN'),
    buildKeyValueTable([
      ['Chuyên cần', '{{TASK_ATTENDANCE}}'],
      ['Tham gia học tập', '{{TASK_PARTICIPATION}}'],
      ['Chuẩn bị bài', '{{TASK_PREPARATION}}'],
      ['Thảo luận', '{{TASK_DISCUSSION}}'],
      ['Thực hành', '{{TASK_PRACTICE}}'],
      ['Làm việc nhóm', '{{TASK_TEAMWORK}}'],
      ['Bài tập và đồ án', '{{TASK_PROJECT}}'],
    ]),

    heading('6. ĐÁNH GIÁ VÀ CHO ĐIỂM'),
    subheading('6.1. Thang điểm'),
    p('{{GRADING_SCALE}}'),
    subheading('6.2. Rubric đánh giá'),
    p('{{RUBRIC_SUMMARY}}'),
    subheading('6.3. Kế hoạch đánh giá và trọng số thành phần đánh giá (Tổng: 100%)'),
    buildTable(
      [2200, 2400, 1771, 1500, 1200],
      ['Thành phần đánh giá', 'Công cụ đánh giá', 'Thời điểm', 'CELO', 'Trọng số (%)'],
      ['{{ASSESS_COMP}}', '{{ASSESS_TOOL}}', '{{ASSESS_TIME}}', '{{ASSESS_CELO}}', '{{ASSESS_WEIGHT}}'],
    ),

    heading('7. GIÁO TRÌNH VÀ TÀI LIỆU HỌC TẬP'),
    subheading('7.1. Tài liệu học tập'),
    buildTable(
      [3600, 2100, 1871, 1500],
      ['Tên tài liệu', 'Tác giả', 'Nhà xuất bản / Năm', 'ISBN / Liên kết'],
      ['{{REF1_TITLE}}', '{{REF1_AUTHOR}}', '{{REF1_PUB}}', '{{REF1_URL}}'],
    ),
    subheading('7.2. Giáo trình chính'),
    buildTable(
      [3600, 2100, 1871, 1500],
      ['Tên giáo trình', 'Tác giả', 'Nhà xuất bản / Năm', 'ISBN / Liên kết'],
      ['{{REF2_TITLE}}', '{{REF2_AUTHOR}}', '{{REF2_PUB}}', '{{REF2_URL}}'],
    ),
    subheading('7.3. Giáo trình và tài liệu tham khảo khác'),
    buildTable(
      [3600, 2100, 1871, 1500],
      ['Tên tài liệu tham khảo', 'Tác giả', 'Nhà xuất bản / Năm', 'ISBN / Liên kết'],
      ['{{REF3_TITLE}}', '{{REF3_AUTHOR}}', '{{REF3_PUB}}', '{{REF3_URL}}'],
    ),

    heading('8. NỘI DUNG CHI TIẾT CỦA HỌC PHẦN'),
    subheading('8.1. Phần lý thuyết'),
    buildTable(
      [900, 2571, 1700, 1600, 1300, 1000],
      ['Tuần/Buổi', 'Nội dung giảng dạy trên lớp', 'Nội dung thảo luận', 'Nội dung tự học', 'Hoạt động đánh giá', 'CELO'],
      ['{{TH_WEEK}}', '{{TH_CLASS}}', '{{TH_DISC}}', '{{TH_SELF}}', '{{TH_ASSESS}}', '{{TH_CELO}}'],
    ),
    subheading('8.2. Phần thực hành'),
    buildTable(
      [900, 1900, 2571, 1500, 1200, 1000],
      ['Tuần/Buổi', 'Tên bài thực hành', 'Nội dung thực hành tại phòng TN', 'Nội dung tự học', 'Phương pháp đánh giá', 'CELO'],
      ['{{PR_WEEK}}', '{{PR_TITLE}}', '{{PR_CONTENT}}', '{{PR_SELF}}', '{{PR_ASSESS}}', '{{PR_CELO}}'],
    ),

    heading('9. YÊU CẦU CỦA GIẢNG VIÊN ĐỐI VỚI HỌC PHẦN'),
    buildKeyValueTable([
      ['Phòng học', '{{REQ_CLASSROOM}}'],
      ['Thiết bị', '{{REQ_EQUIPMENT}}'],
      ['Phần mềm', '{{REQ_SOFTWARE}}'],
      ['Phương tiện giảng dạy', '{{REQ_TEACHING_AIDS}}'],
      ['Điều kiện phục vụ học tập', '{{REQ_CONDITIONS}}'],
    ]),

    heading('10. BIÊN SOẠN VÀ CẬP NHẬT ĐỀ CƯƠNG CHI TIẾT'),
    buildKeyValueTable([
      ['Năm học biên soạn', '{{ACADEMIC_YEAR}}'],
      ['Ngày biên soạn', '{{COMPILE_DATE}}'],
      ['Số lần chỉnh sửa', '{{REVISION_COUNT}}'],
      ['Ngày cập nhật gần nhất', '{{LAST_UPDATED_DATE}}'],
      ['Nội dung chỉnh sửa', '{{REVISION_SUMMARY}}'],
    ]),
    p(' '),
    buildTable(
      [3023, 3024, 3024],
      ['NGƯỜI BIÊN SOẠN', 'TRƯỞNG BỘ MÔN', 'TRƯỞNG KHOA PHÊ DUYỆT'],
      ['{{SIGN_AUTHOR}}', '{{SIGN_DEPT_HEAD}}', '{{SIGN_DEAN}}'],
    ),

    p('PHỤ LỤC 3A: GIẢNG VIÊN PHỤ TRÁCH HỌC PHẦN', {
      bold: true,
      sizeHalfPt: 24,
      color: '0F2A4A',
      pageBreakBefore: true,
      spaceBefore: 60,
      spaceAfter: 100,
    }),
    buildTable(
      [1300, 1500, 1400, 1800, 1571, 1500],
      ['Vai trò', 'Họ và tên', 'Học hàm, học vị', 'Địa chỉ cơ quan', 'Điện thoại / Email', 'Website & Liên hệ'],
      ['{{LEC_ROLE}}', '{{LEC_NAME}}', '{{LEC_TITLE}}', '{{LEC_OFFICE}}', '{{LEC_CONTACT}}', '{{LEC_WEB}}'],
    ),

    heading('PHỤ LỤC 3B: RUBRIC ĐÁNH GIÁ'),
    p('{{RUBRIC_BLOCK_TITLE}}', { bold: true, sizeHalfPt: 22, color: '1E3A8A', spaceBefore: 120, spaceAfter: 60, keepNext: true }),
    buildTable(
      [1600, 771, 1675, 1675, 1675, 1675],
      ['Tiêu chí đánh giá', 'Trọng số', 'Mức Giỏi (9.0–10)', 'Mức Khá (7.0–8.9)', 'Mức TB (5.0–6.9)', 'Mức Yếu (< 5.0)'],
      ['{{RUB_CRITERION}}', '{{RUB_WEIGHT}}', '{{RUB_EXCEL}}', '{{RUB_GOOD}}', '{{RUB_AVG}}', '{{RUB_POOR}}'],
    ),
  ].join('\n');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyContent}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rId2"/>
      <w:footerReference w:type="default" r:id="rId3"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`,
  );

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return buf;
}
