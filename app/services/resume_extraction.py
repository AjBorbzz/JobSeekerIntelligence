from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile
from zlib import error as ZlibError

from pypdf import PdfReader
from pypdf.errors import PyPdfError

MAX_RESUME_BYTES = 5 * 1024 * 1024
MAX_RESUME_CHARACTERS = 20_000
MAX_PDF_PAGES = 30
MAX_DOCUMENT_XML_BYTES = 2 * 1024 * 1024
WORD_NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


class ResumeFileError(ValueError):
    pass


def read_pdf(content: bytes) -> str:
    if not content.startswith(b"%PDF-"):
        raise ResumeFileError("The selected file is not a PDF.")
    pdf = PdfReader(BytesIO(content))
    if pdf.is_encrypted:
        raise ResumeFileError("Use an unlocked PDF, DOCX, or TXT file.")
    if len(pdf.pages) > MAX_PDF_PAGES:
        raise ResumeFileError(f"PDF résumés can have up to {MAX_PDF_PAGES} pages.")
    pages = []
    size = 0
    for page in pdf.pages:
        text = (page.extract_text() or "").strip()
        size += len(text)
        if size > MAX_RESUME_CHARACTERS:
            raise ResumeFileError(f"The résumé exceeds {MAX_RESUME_CHARACTERS:,} characters of extracted text.")
        pages.append(text)
    return "\n\n".join(pages)


def read_docx(content: bytes) -> str:
    with ZipFile(BytesIO(content)) as archive:
        entry = archive.getinfo("word/document.xml")
        if entry.file_size > MAX_DOCUMENT_XML_BYTES:
            raise ResumeFileError("The DOCX document content is too large to read.")
        with archive.open(entry) as source:
            xml = source.read(MAX_DOCUMENT_XML_BYTES + 1).decode("utf-8-sig")
    if len(xml) > MAX_DOCUMENT_XML_BYTES or "<!DOCTYPE" in xml or "<!ENTITY" in xml:
        raise ResumeFileError("The DOCX contains unsupported document markup.")
    document = ElementTree.fromstring(xml)
    body = document.find("w:body", WORD_NS)
    if body is None:
        raise ResumeFileError("The DOCX document body could not be read.")
    return "\n".join(
        "".join(run.text or "" for run in paragraph.iterfind(".//w:t", WORD_NS))
        for paragraph in body.iterfind(".//w:p", WORD_NS)
    )


def extract_resume_text(filename: str, content: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx", ".txt"}:
        raise ResumeFileError("Upload a PDF, DOCX, or TXT file.")
    try:
        if suffix == ".pdf":
            text = read_pdf(content)
        elif suffix == ".docx":
            text = read_docx(content)
        else:
            text = content.decode("utf-8-sig")
    except ResumeFileError:
        raise
    except (BadZipFile, ElementTree.ParseError, LookupError, OSError, PyPdfError, RuntimeError, ValueError, ZlibError) as exc:
        raise ResumeFileError("This file could not be read. Try a text-based PDF, standard DOCX, or UTF-8 TXT file.") from exc

    text = text.strip()
    if len(text) > MAX_RESUME_CHARACTERS:
        raise ResumeFileError(f"The résumé exceeds {MAX_RESUME_CHARACTERS:,} characters of extracted text.")
    if any(not character.isprintable() and not character.isspace() for character in text):
        raise ResumeFileError("The résumé contains unreadable text. Try exporting it as UTF-8 TXT.")
    if not any(character.isalnum() for character in text):
        raise ResumeFileError("No readable text was found. Use a text-based PDF, DOCX, or TXT file.")
    return text
