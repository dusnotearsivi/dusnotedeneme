#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from pathlib import Path

from pypdf import PdfReader


QUESTION_OPTIONS = ("A", "B", "C", "D", "E")
QUESTION_START_RE = re.compile(r"^(\d+)\.\s+(.+)$")
OPTION_RE = re.compile(r"^([A-E])\)\s+(.+)$")
ANSWER_RE = re.compile(r"^Doğru Cevap:\s*([A-E])$")
SECTION_RE = re.compile(r"^(TEMEL BİLİMLER|KLİNİK BİLİMLER)$")
SUBJECT_RE = re.compile(r"^[A-ZÇĞİÖŞÜa-zçğıöşü, /-]+\(\d+ Soru\)$")

SKIP_EXACT = {
    "DUS DENEME SINAVI",
    "Diş Hekimliği Uzmanlık Sınavı",
    "Zorluk Düzeyi: Orta-Üst",
    "Temel Bilimler",
    "40 Soru",
    "Klinik Bilimler",
    "80 Soru",
    "Toplam",
    "120 Soru",
    "Bu sınav eğitim amaçlı hazırlanmıştır.",
    "Her sorunun altında doğru cevap ve açıklaması bulunmaktadır.",
}


def clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def subject_name(line: str) -> str:
    return re.sub(r"\s*\(\d+ Soru\)$", "", line).strip()


def slugify(value: str) -> str:
    translated = str.maketrans(
        {
            "ç": "c",
            "Ç": "c",
            "ğ": "g",
            "Ğ": "g",
            "ı": "i",
            "İ": "i",
            "ö": "o",
            "Ö": "o",
            "ş": "s",
            "Ş": "s",
            "ü": "u",
            "Ü": "u",
        }
    )
    normalized = value.translate(translated).lower()
    return re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")


def build_question(number: int, stem_start: str, section: str | None, subject: str | None) -> dict:
    return {
        "number": number,
        "section": section,
        "subject": subject,
        "stem_parts": [stem_start] if stem_start else [],
        "options": {},
        "correctOption": None,
        "explanation_parts": [],
    }


def finalize_question(question: dict) -> dict:
    options = []

    for key in QUESTION_OPTIONS:
        if key in question["options"]:
            options.append(
                {
                    "key": key,
                    "text": clean_text(" ".join(question["options"][key])),
                }
            )

    explanation = clean_text(" ".join(question["explanation_parts"]))
    explanation = explanation.split("CEVAP ANAHTARI", 1)[0].strip()

    return {
        "id": f"q-{question['number']:03d}",
        "number": question["number"],
        "section": question["section"],
        "subject": question["subject"],
        "prompt": clean_text(" ".join(question["stem_parts"])),
        "options": options,
        "correctOption": question["correctOption"],
        "explanation": explanation,
    }


def parse_questions(pdf_path: Path) -> tuple[list[dict], int]:
    reader = PdfReader(str(pdf_path))

    questions: list[dict] = []
    current_question: dict | None = None
    current_option: str | None = None
    current_section: str | None = None
    current_subject: str | None = None

    for page in reader.pages:
        raw_text = page.extract_text() or ""

        for raw_line in raw_text.splitlines():
            line = clean_text(raw_line)

            if not line:
                continue

            if line.startswith("DUS Deneme Sınavı — Sayfa "):
                continue

            if line in SKIP_EXACT:
                continue

            if line.startswith("Temel Bilimler:") or line.startswith("Klinik Bilimler:"):
                continue

            if line == "CEVAP ANAHTARI":
                if current_question is not None:
                    questions.append(finalize_question(current_question))
                return questions, len(reader.pages)

            if current_question and current_question["correctOption"] is not None:
                if SECTION_RE.match(line):
                    questions.append(finalize_question(current_question))
                    current_question = None
                    current_option = None
                    current_section = "temel-bilimler" if line == "TEMEL BİLİMLER" else "klinik-bilimler"
                    continue

                if SUBJECT_RE.match(line):
                    questions.append(finalize_question(current_question))
                    current_question = None
                    current_option = None
                    current_subject = subject_name(line)
                    continue

            if SECTION_RE.match(line):
                current_section = "temel-bilimler" if line == "TEMEL BİLİMLER" else "klinik-bilimler"
                continue

            if SUBJECT_RE.match(line):
                current_subject = subject_name(line)
                continue

            question_match = QUESTION_START_RE.match(line)
            if question_match and (current_question is None or current_question["correctOption"] is not None):
                if current_question is not None:
                    questions.append(finalize_question(current_question))

                current_question = build_question(
                    number=int(question_match.group(1)),
                    stem_start=question_match.group(2),
                    section=current_section,
                    subject=current_subject,
                )
                current_option = None
                continue

            if current_question is None:
                continue

            option_match = OPTION_RE.match(line)
            if option_match:
                current_option = option_match.group(1)
                current_question["options"].setdefault(current_option, []).append(option_match.group(2))
                continue

            answer_match = ANSWER_RE.match(line)
            if answer_match:
                current_question["correctOption"] = answer_match.group(1)
                current_option = None
                continue

            if current_option is not None and current_question["correctOption"] is None:
                current_question["options"].setdefault(current_option, []).append(line)
            elif current_question["correctOption"] is None:
                current_question["stem_parts"].append(line)
            else:
                current_question["explanation_parts"].append(line)

    if current_question is not None:
        questions.append(finalize_question(current_question))

    return questions, len(reader.pages)


def build_exam_payload(
    *,
    pdf_path: Path,
    slug: str,
    title: str,
    subtitle: str,
    description: str,
    duration_minutes: int,
) -> dict:
    questions, page_count = parse_questions(pdf_path)

    section_names = {
        "temel-bilimler": "Temel Bilimler",
        "klinik-bilimler": "Klinik Bilimler",
    }
    section_counts = Counter(question["section"] for question in questions if question["section"])
    subject_counts = Counter(question["subject"] for question in questions if question["subject"])

    payload = {
        "id": slug,
        "slug": slug,
        "title": title,
        "subtitle": subtitle,
        "description": description,
        "durationMinutes": duration_minutes,
        "questionCount": len(questions),
        "source": {
            "fileName": pdf_path.name,
            "pageCount": page_count,
        },
        "sections": [
            {
                "id": section_id,
                "title": section_names[section_id],
                "questionCount": section_counts[section_id],
            }
            for section_id in ("temel-bilimler", "klinik-bilimler")
            if section_counts[section_id]
        ],
        "subjects": [
            {
                "id": slugify(subject),
                "title": subject,
                "questionCount": count,
            }
            for subject, count in subject_counts.items()
        ],
        "questions": questions,
    }

    if len(questions) != 120:
        raise ValueError(f"120 soru bekleniyordu, {len(questions)} soru ayrıştırıldı.")

    for question in questions:
        if len(question["options"]) != 5:
            raise ValueError(f"{question['number']}. soruda 5 şık yok.")
        if not question["correctOption"]:
            raise ValueError(f"{question['number']}. soruda doğru cevap bulunamadı.")

    return payload


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="DUS deneme PDF dosyasını JSON veri setine çevirir.")
    parser.add_argument("--input", required=True, help="Kaynak PDF dosya yolu")
    parser.add_argument("--output", required=True, help="Oluşturulacak JSON dosya yolu")
    parser.add_argument("--slug", required=True, help="Sınav slug değeri")
    parser.add_argument("--title", default="DUS Deneme Sınavı", help="Sınav başlığı")
    parser.add_argument(
        "--subtitle",
        default="Gerçek zamanlı sınav microsite veri seti",
        help="Sınav alt başlığı",
    )
    parser.add_argument(
        "--description",
        default="DUSNote için hazırlanan bağımsız deneme sınavı microsite veri seti.",
        help="Sınav açıklaması",
    )
    parser.add_argument(
        "--duration-minutes",
        type=int,
        default=150,
        help="Sınav süresi (dakika)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    input_path = Path(args.input).expanduser().resolve()
    output_path = Path(args.output).expanduser().resolve()

    payload = build_exam_payload(
        pdf_path=input_path,
        slug=args.slug,
        title=args.title,
        subtitle=args.subtitle,
        description=args.description,
        duration_minutes=args.duration_minutes,
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"JSON oluşturuldu: {output_path}")


if __name__ == "__main__":
    main()
