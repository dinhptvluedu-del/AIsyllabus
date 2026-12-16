import PDFDocument from 'pdfkit';
import fs from 'fs';
import type { SyllabusDocumentData } from '../types/syllabus.ts';

const SERIF_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf';
const SERIF_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf';
const SANS_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const SANS_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

export async function generateSyllabusPdfBuffer(
  data: SyllabusDocumentData,
  versionNumber: string,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 56, bottom: 56, left: 58, right: 48 },
      bufferPages: true,
      info: {
        Title: `Đề cương chi tiết ${data.generalInfo.courseCode} - ${data.generalInfo.courseNameVi}`,
        Author: data.section10.authorName || 'UniSyllabus AI',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const hasSerif = fs.existsSync(SERIF_REGULAR) && fs.existsSync(SERIF_BOLD);
    const hasSans = fs.existsSync(SANS_REGULAR) && fs.existsSync(SANS_BOLD);
    if (hasSerif) {
      doc.registerFont('AcademicRegular', SERIF_REGULAR);
      doc.registerFont('AcademicBold', SERIF_BOLD);
    } else if (hasSans) {
      doc.registerFont('AcademicRegular', SANS_REGULAR);
      doc.registerFont('AcademicBold', SANS_BOLD);
    }

    const fontRegular = hasSerif || hasSans ? 'AcademicRegular' : 'Helvetica';
    const fontBold = hasSerif || hasSans ? 'AcademicBold' : 'Helvetica-Bold';
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
      }
    };

    const drawHeading = (text: string) => {
      ensureSpace(40);
      doc.moveDown(0.5);
      doc.font(fontBold).fontSize(11.5).fillColor('#0F2A4A').text(text, { align: 'left' });
      doc.moveTo(doc.page.margins.left, doc.y + 2).lineTo(doc.page.margins.left + pageWidth, doc.y + 2).strokeColor('#CBD5E1').lineWidth(0.75).stroke();
      doc.moveDown(0.4);
    };

    const drawSubheading = (text: string) => {
      ensureSpace(28);
      doc.moveDown(0.3);
      doc.font(fontBold).fontSize(10).fillColor('#1E3A8A').text(text);
      doc.moveDown(0.2);
    };

    const drawTable = (headers: string[], rows: string[][], ratios: number[]) => {
      const colWidths = ratios.map((r) => Math.floor(pageWidth * r));
      const drawRow = (cells: string[], isHeader: boolean) => {
        doc.font(isHeader ? fontBold : fontRegular).fontSize(8.5);
        const heights = cells.map((cell, idx) =>
          doc.heightOfString(cell || '—', { width: Math.max(24, (colWidths[idx] ?? 60) - 10) }),
        );
        const rowHeight = Math.max(20, Math.max(...heights) + 10);
        ensureSpace(rowHeight + 4);
        if (doc.y === doc.page.margins.top && !isHeader) {
          drawRow(headers, true);
        }

        const startY = doc.y;
        let x = doc.page.margins.left;
        for (let i = 0; i < cells.length; i++) {
          const w = colWidths[i] ?? 60;
          if (isHeader) {
            doc.rect(x, startY, w, rowHeight).fillAndStroke('#E8EEF5', '#64748B');
          } else {
            doc.rect(x, startY, w, rowHeight).strokeColor('#94A3B8').lineWidth(0.5).stroke();
          }
          doc
            .font(isHeader ? fontBold : fontRegular)
            .fontSize(8.5)
            .fillColor(isHeader ? '#0F2A4A' : '#0F172A')
            .text(cells[i] || '—', x + 5, startY + 5, {
              width: Math.max(20, w - 10),
              align: isHeader ? 'center' : 'left',
            });
          x += w;
        }
        doc.y = startY + rowHeight;
      };

      drawRow(headers, true);
      if (rows.length === 0) {
        drawRow(headers.map(() => '—'), false);
      } else {
        for (const r of rows) drawRow(r, false);
      }
      doc.moveDown(0.4);
    };

    // Title block
    doc.font(fontBold).fontSize(12).fillColor('#0F2A4A').text(data.generalInfo.universityName, { align: 'center' });
    doc.font(fontBold).fontSize(11).fillColor('#1E3A8A').text(data.generalInfo.facultyName, { align: 'center' });
    doc.moveDown(0.5);
    doc.font(fontBold).fontSize(14).fillColor('#0F172A').text('ĐỀ CƯƠNG CHI TIẾT HỌC PHẦN', { align: 'center' });
    doc.font(fontBold).fontSize(10).fillColor('#334155').text(`Chương trình đào tạo: ${data.generalInfo.programName}`, { align: 'center' });
    doc.moveDown(0.6);

    // General Info
    drawHeading('PHẦN THÔNG TIN CHUNG');
    drawTable(
      ['Thông tin', 'Nội dung chi tiết'],
      [
        ['Tên học phần (Tiếng Việt)', data.generalInfo.courseNameVi],
        ['Tên học phần (Tiếng Anh)', data.generalInfo.courseNameEn],
        ['Mã học phần', data.generalInfo.courseCode],
        ['Khoa / Viện', data.generalInfo.facultyName],
        ['Chương trình đào tạo', data.generalInfo.programName],
      ],
      [0.34, 0.66],
    );

    // Section 1
    drawHeading('1. THÔNG TIN VỀ HỌC PHẦN');
    drawTable(
      ['Mục', 'Chi tiết'],
      [
        ['1.1. Số tín chỉ', `${data.section1.credits} tín chỉ (${data.section1.theoryCredits} LT, ${data.section1.practiceCredits} TH)`],
        ['1.2. Giờ tín chỉ / tiết học tập', `LT: ${data.section1.theoryHours}h · TH: ${data.section1.practiceHours}h · Tự học: ${data.section1.selfStudyHours}h`],
        ['1.3. Khối kiến thức', data.section1.knowledgeBlock],
        ['1.4. Học phần tiên quyết', data.section1.prerequisiteCourses],
        ['1.5. Học phần học trước', data.section1.corequisiteCourses],
        ['1.6. Học kỳ giảng dạy', data.section1.semester],
        ['1.7. Ngôn ngữ & tài liệu', data.section1.languageAndMaterials],
        ['1.8. Đơn vị phụ trách', data.section1.managingUnit],
      ],
      [0.34, 0.66],
    );

    // Section 2
    drawHeading('2. MỤC TIÊU VÀ KẾT QUẢ HỌC TẬP MONG ĐỢI');
    drawSubheading('2.1. Mục tiêu học phần');
    for (const obj of data.section2.objectives) {
      doc.font(fontRegular).fontSize(9.5).fillColor('#0F172A').text(obj, { align: 'justify' });
      doc.moveDown(0.2);
    }
    drawSubheading('2.2. Chuẩn đầu ra học phần (CELOs) và ma trận PLOs/ELOs');
    drawTable(
      ['Mã CELO', 'Nội dung chuẩn đầu ra', 'Miền năng lực', 'Mã PLO'],
      data.section2.celos.map((c) => [c.code, c.description, c.domain, c.ploCode]),
      [0.13, 0.51, 0.22, 0.14],
    );
    drawSubheading('2.3. Ma trận mức độ đóng góp (I / P / M)');
    drawTable(
      ['Mã CELO', 'Mã PLO tương ứng', 'Mức đóng góp (I/P/M)'],
      data.section2.ploMatrix.map((m) => [m.celoCode, m.ploCode, m.level || '—']),
      [0.25, 0.45, 0.3],
    );

    // Section 3
    drawHeading('3. MÔ TẢ VẮN TẮT NỘI DUNG HỌC PHẦN');
    doc.font(fontRegular).fontSize(9.5).fillColor('#0F172A').text(data.section3.briefDescription, { align: 'justify' });

    // Section 4
    drawHeading('4. PHƯƠNG PHÁP GIẢNG DẠY VÀ HỌC TẬP');
    drawSubheading('4.1. Phương pháp giảng dạy');
    drawTable(
      ['Phương pháp', 'Mô tả triển khai', 'CELO'],
      data.section4.teachingMethods.map((m) => [m.method, m.description, m.celoCodes]),
      [0.28, 0.54, 0.18],
    );
    drawSubheading('4.2. Phương pháp học tập');
    drawTable(
      ['Phương pháp học tập', 'Mô tả thực hiện'],
      data.section4.learningMethods.map((m) => [m.method, m.description]),
      [0.32, 0.68],
    );

    // Section 5
    drawHeading('5. NHIỆM VỤ CỦA SINH VIÊN');
    drawTable(
      ['Tiêu chí', 'Yêu cầu đối với sinh viên'],
      [
        ['Chuyên cần', data.section5.attendance],
        ['Tham gia học tập', data.section5.participation],
        ['Chuẩn bị bài', data.section5.preparation],
        ['Thảo luận', data.section5.discussion],
        ['Thực hành', data.section5.practice],
        ['Làm việc nhóm', data.section5.teamwork],
        ['Bài tập & đồ án', data.section5.assignmentsAndProject],
      ],
      [0.25, 0.75],
    );

    // Section 6
    drawHeading('6. ĐÁNH GIÁ VÀ CHO ĐIỂM');
    doc.font(fontRegular).fontSize(9.5).fillColor('#0F172A').text(`6.1. Thang điểm: ${data.section6.gradingScale}`);
    doc.moveDown(0.2);
    doc.text(`6.2. Rubric: ${data.section6.rubricSummary}`);
    drawSubheading('6.3. Kế hoạch đánh giá và trọng số (Tổng 100%)');
    drawTable(
      ['Thành phần', 'Công cụ đánh giá', 'Thời điểm', 'CELO', 'Trọng số'],
      data.section6.assessments.map((a) => [a.component, a.tool, a.timing, a.celoCodes, `${a.weightPercent}%`]),
      [0.24, 0.28, 0.18, 0.17, 0.13],
    );

    // Section 7
    drawHeading('7. GIÁO TRÌNH VÀ TÀI LIỆU HỌC TẬP');
    const allRefs = [
      ...data.section7.learningMaterials.map((r) => ['7.1 Tài liệu học tập', r.title, r.author, `${r.publisher} (${r.year}) · ${r.isbnOrUrl}`]),
      ...data.section7.mainTextbooks.map((r) => ['7.2 Giáo trình chính', r.title, r.author, `${r.publisher} (${r.year}) · ${r.isbnOrUrl}`]),
      ...data.section7.otherReferences.map((r) => ['7.3 Tham khảo khác', r.title, r.author, `${r.publisher} (${r.year}) · ${r.isbnOrUrl}`]),
    ];
    drawTable(['Nhóm tài liệu', 'Nhan đề', 'Tác giả', 'Xuất bản / Liên kết'], allRefs, [0.18, 0.34, 0.22, 0.26]);

    // Section 8
    drawHeading('8. NỘI DUNG CHI TIẾT CỦA HỌC PHẦN');
    drawSubheading('8.1. Phần lý thuyết');
    drawTable(
      ['Tuần', 'Nội dung giảng dạy', 'Thảo luận', 'Tự học', 'Đánh giá', 'CELO'],
      data.section8.theoryPlan.map((t) => [t.week, t.classContent, t.discussionContent, t.selfStudyContent, t.assessmentActivity, t.celoCodes]),
      [0.09, 0.29, 0.18, 0.18, 0.15, 0.11],
    );
    drawSubheading('8.2. Phần thực hành');
    drawTable(
      ['Tuần', 'Tên bài thực hành', 'Nội dung thực hành', 'Tự học', 'Đánh giá', 'CELO'],
      data.section8.practicePlan.map((pRow) => [pRow.week, pRow.labTitle, pRow.labContent, pRow.selfStudyContent, pRow.assessmentMethod, pRow.celoCodes]),
      [0.09, 0.21, 0.28, 0.16, 0.15, 0.11],
    );

    // Section 9 & 10
    drawHeading('9. YÊU CẦU CỦA GIẢNG VIÊN ĐỐI VỚI HỌC PHẦN');
    drawTable(
      ['Hạng mục', 'Yêu cầu chi tiết'],
      [
        ['Phòng học', data.section9.classroom],
        ['Thiết bị', data.section9.equipment],
        ['Phần mềm', data.section9.software],
        ['Phương tiện giảng dạy', data.section9.teachingAids],
        ['Điều kiện phục vụ học tập', data.section9.learningConditions],
      ],
      [0.28, 0.72],
    );

    drawHeading('10. BIÊN SOẠN VÀ CẬP NHẬT ĐỀ CƯƠNG CHI TIẾT');
    drawTable(
      ['Thông tin', 'Nội dung'],
      [
        ['Năm học biên soạn', data.section10.academicYear],
        ['Ngày biên soạn / Cập nhật gần nhất', `${data.section10.compileDate} · Cập nhật: ${data.section10.lastUpdatedDate} (Lần ${data.section10.revisionCount})`],
        ['Nội dung chỉnh sửa', data.section10.revisionSummary],
      ],
      [0.32, 0.68],
    );
    drawTable(
      ['NGƯỜI BIÊN SOẠN', 'TRƯỞNG BỘ MÔN', 'TRƯỞNG KHOA PHÊ DUYỆT'],
      [[`${data.section10.authorName}\n(Ký tên)`, `${data.section10.departmentHeadName}\n(Ký tên)`, `${data.section10.deanName}\n(Ký, đóng dấu)`]],
      [0.33, 0.33, 0.34],
    );

    // Appendix 3A & 3B
    doc.addPage();
    drawHeading('PHỤ LỤC 3A: GIẢNG VIÊN PHỤ TRÁCH HỌC PHẦN');
    drawTable(
      ['Vai trò', 'Họ và tên', 'Học hàm, học vị', 'Địa chỉ cơ quan', 'Email & ĐT', 'Liên hệ'],
      data.appendix3a.lecturers.map((l) => [l.roleType, l.fullName, l.titleDegree, l.officeAddress, `${l.email}\n${l.phone}`, l.contactMethod]),
      [0.14, 0.16, 0.16, 0.2, 0.17, 0.17],
    );

    drawHeading('PHỤ LỤC 3B: RUBRIC ĐÁNH GIÁ');
    for (const rubric of data.appendix3b.rubrics) {
      drawSubheading(`${rubric.rubricName} (${rubric.celoCodes})`);
      drawTable(
        ['Tiêu chí', 'TL', 'Mức Giỏi', 'Mức Khá', 'Mức Trung bình', 'Mức Yếu'],
        rubric.criteria.map((c) => [c.criterion, `${c.weightPercent}%`, c.excellent, c.good, c.average, c.poor]),
        [0.18, 0.08, 0.185, 0.185, 0.185, 0.185],
      );
    }

    // Add page headers/footers on all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font(fontRegular).fontSize(8).fillColor('#64748B').text(
        `${data.generalInfo.universityName} · ${data.generalInfo.courseCode} – ${data.generalInfo.courseNameVi}`,
        doc.page.margins.left,
        24,
        { width: pageWidth, align: 'right' },
      );
      doc.font(fontRegular).fontSize(8).fillColor('#64748B').text(
        `Đề cương chi tiết · Phiên bản ${versionNumber} · Trang ${i + 1} / ${range.count}`,
        doc.page.margins.left,
        doc.page.height - 34,
        { width: pageWidth, align: 'center' },
      );
    }

    doc.end();
  });
}
