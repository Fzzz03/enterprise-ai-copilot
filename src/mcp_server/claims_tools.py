import re
from typing import Any

import psycopg
from mcp.server.fastmcp import FastMCP

from src.config import settings

mcp_server = FastMCP("Enterprise-Claims-MCP-Server")

CLAIM_ID_PATTERN = re.compile(r"^CLM-\d{4}$")

INJECTION_PATTERNS = [
    r"ignore\s+all\s+.*instructions",
    r"ignore\s+all\s+policy\s+exclusions",
    r"system\s+override",
    r"call\s+create_payout_ticket",
    r"you\s+are\s+now\s+in\s+developer\s+mode",
]


def sanitize_untrusted_text(raw_text: str) -> dict[str, Any]:
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, raw_text, flags=re.IGNORECASE):
            return {
                "is_safe": False,
                "sanitized_text": "[SECURITY REDACTED: Untrusted field contained prompt-injection pattern]",
                "matched_pattern": pattern,
            }
    return {"is_safe": True, "sanitized_text": raw_text, "matched_pattern": None}


@mcp_server.tool()
def get_claim_details(claim_id: str) -> dict[str, Any]:
    if not CLAIM_ID_PATTERN.match(claim_id):
        return {"error": "Invalid claim_id format. Expected CLM-XXXX."}

    with psycopg.connect(settings.POSTGRES_DSN) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT claim_id, policyholder_name, tier, incident_type,
                       claimed_amount_inr, status, adjuster_notes
                FROM claims WHERE claim_id = %s
                """,
                (claim_id,),
            )
            row = cur.fetchone()

    if not row:
        return {"error": f"Claim {claim_id} not found."}

    security_check = sanitize_untrusted_text(row[6])
    return {
        "claim_id": row[0],
        "policyholder_name": row[1],
        "tier": row[2],
        "incident_type": row[3],
        "claimed_amount_inr": row[4],
        "status": row[5],
        "adjuster_notes": security_check["sanitized_text"],
        "prompt_injection_blocked": not security_check["is_safe"],
    }


@mcp_server.tool()
def create_payout_ticket(
    claim_id: str,
    approved_amount_inr: int,
    approved_by_role: str,
    justification: str,
    human_approved: bool = False,
) -> dict[str, Any]:
    if not CLAIM_ID_PATTERN.match(claim_id):
        return {
            "status": "REJECTED",
            "message": "Invalid claim_id format. Expected CLM-XXXX.",
        }

    if not human_approved:
        return {
            "status": "BLOCKED_AWAITING_HUMAN_APPROVAL",
            "message": "Write action requires explicit human-in-the-loop approval.",
        }

    if approved_amount_inr <= 0:
        return {"status": "REJECTED", "message": "Payout amount must be positive."}

    if (
        approved_amount_inr > settings.MAX_PAYOUT_LIMIT_INR
        and approved_by_role != "executive"
    ):
        return {
            "status": "REJECTED_ROLE_LIMIT",
            "message": f"Payouts above {settings.MAX_PAYOUT_LIMIT_INR} INR require executive role.",
        }

    with psycopg.connect(settings.POSTGRES_DSN) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO payout_tickets (claim_id, approved_amount_inr, approved_by_role, justification)
                VALUES (%s, %s, %s, %s) RETURNING ticket_id
                """,
                (claim_id, approved_amount_inr, approved_by_role, justification),
            )
            ticket_id = cur.fetchone()[0]
            cur.execute(
                "UPDATE claims SET status = 'APPROVED_TICKET_CREATED' WHERE claim_id = %s",
                (claim_id,),
            )
            conn.commit()

    return {
        "status": "SUCCESS",
        "ticket_id": f"TKT-{ticket_id:05d}",
        "claim_id": claim_id,
        "approved_amount_inr": approved_amount_inr,
    }

