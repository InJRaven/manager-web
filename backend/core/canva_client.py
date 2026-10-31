from typing import Any
import httpx
from core.config import get_settings

settings = get_settings()


class CanvaClientError(Exception):
    def __init__(self, message: str, status_code: int = 502, detail: Any = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.detail = detail


class CanvaClient:
    def __init__(self, base_url: str | None = None, api_secret: str | None = None):
        self.base_url = (base_url or settings.CANVA_API_URL).rstrip("/")
        self.api_secret = api_secret or settings.CANVA_API_SECRET

    def _headers(self, custom_headers: dict[str, str] | None = None) -> dict[str, str]:
        headers = {}
        if self.api_secret:
            headers["X-API-Key"] = self.api_secret
        if custom_headers:
            headers.update(custom_headers)
        return headers

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json: Any = None,
        data: dict[str, Any] | None = None,
        files: Any = None,
        headers: dict[str, str] | None = None,
        timeout: float = 30.0,
    ) -> Any:
        url = f"{self.base_url}/{path.lstrip('/')}"
        req_headers = self._headers(headers)

        # Clean None values from params
        clean_params = {k: v for k, v in (params or {}).items() if v is not None}

        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                response = await client.request(
                    method=method,
                    url=url,
                    params=clean_params,
                    json=json,
                    data=data,
                    files=files,
                    headers=req_headers,
                )
            except httpx.TimeoutException as exc:
                raise CanvaClientError(
                    f"Canva API timeout sau {timeout}s",
                    status_code=504,
                    detail=str(exc),
                ) from exc
            except httpx.RequestError as exc:
                raise CanvaClientError(
                    f"Không thể kết nối tới Canva service: {exc}",
                    status_code=502,
                    detail=str(exc),
                ) from exc

        if response.status_code >= 400:
            error_detail: Any = None
            try:
                error_detail = response.json()
            except Exception:
                error_detail = response.text

            raise CanvaClientError(
                f"Canva service trả về lỗi ({response.status_code})",
                status_code=response.status_code,
                detail=error_detail,
            )

        if response.status_code == 204 or not response.content:
            return None

        try:
            return response.json()
        except Exception:
            return response.text

    # --- Health & Stock ---
    async def get_health(self, pool: str = "canva_default", check_itoken: bool = True) -> Any:
        return await self._request(
            "GET",
            "/health",
            params={"pool": pool, "check_itoken": str(check_itoken).lower()},
        )

    async def get_stock(self, pool: str = "canva_default") -> Any:
        return await self._request("GET", "/stock", params={"pool": pool})

    # --- Sessions ---
    async def get_sessions(self) -> Any:
        return await self._request("GET", "/sessions")

    async def import_session_form(
        self,
        raw_cookie: str,
        external_team_id: str | None = None,
        label: str | None = None,
        owner_email: str | None = None,
        owner_name: str | None = None,
        pool: str = "canva_default",
    ) -> Any:
        data: dict[str, Any] = {
            "raw_cookie": raw_cookie,
            "pool": pool,
        }
        if external_team_id:
            data["external_team_id"] = external_team_id
        if label:
            data["label"] = label
        if owner_email:
            data["owner_email"] = owner_email
        if owner_name:
            data["owner_name"] = owner_name

        return await self._request("POST", "/sessions/import-form", data=data, timeout=60.0)

    async def pause_all_teams_for_account(self, account_id: str | int) -> Any:
        return await self._request("POST", f"/sessions/{account_id}/pause-all-teams")

    # --- Teams & Members ---
    async def get_teams(
        self,
        pool: str | None = None,
        include_inactive: bool = True,
        include_roster: bool = False,
    ) -> Any:
        params: dict[str, Any] = {
            "include_inactive": str(include_inactive).lower(),
            "include_roster": str(include_roster).lower(),
        }
        if pool:
            params["pool"] = pool
        return await self._request("GET", "/teams", params=params)

    async def create_team(
        self,
        account_id: str | int,
        external_team_id: str,
        team_name: str,
        pool: str = "canva_default",
        capacity_detected: int = 50,
        sheet_enabled: bool = True,
    ) -> Any:
        payload = {
            "account_id": account_id,
            "external_team_id": external_team_id,
            "team_name": team_name,
            "pool": pool,
            "capacity_detected": capacity_detected,
            "sheet_enabled": sheet_enabled,
        }
        return await self._request("POST", "/teams", json=payload)

    async def scan_all_teams(self) -> Any:
        return await self._request("POST", "/teams/scan-all", timeout=180.0)

    async def scan_team(self, team_id: str | int) -> Any:
        return await self._request("POST", f"/teams/{team_id}/scan", timeout=120.0)

    async def get_team_roster(self, team_id: str | int) -> Any:
        return await self._request("GET", f"/teams/{team_id}/roster")

    async def set_team_ops_pause(
        self,
        team_id: str | int,
        ops_paused: bool,
        reason: str | None = None,
    ) -> Any:
        payload = {"ops_paused": ops_paused, "reason": reason}
        return await self._request("POST", f"/teams/{team_id}/ops-pause", json=payload)

    async def invite_team_member(
        self,
        team_id: str | int,
        email: str,
        order_code: str | None = None,
        role: str = "B",
        subscription_days: int | None = None,
    ) -> Any:
        payload: dict[str, Any] = {
            "email": email,
            "role": role,
        }
        if order_code:
            payload["order_code"] = order_code
        if subscription_days is not None:
            payload["subscription_days"] = subscription_days
        return await self._request("POST", f"/teams/{team_id}/invite", json=payload)

    async def delete_pending_invite(self, team_id: str | int, email: str) -> Any:
        return await self._request(
            "POST",
            f"/teams/{team_id}/pending/delete",
            json={"email": email},
        )

    async def remove_team_member(
        self,
        team_id: str | int,
        email: str | None = None,
        user_id: str | None = None,
    ) -> Any:
        payload: dict[str, Any] = {}
        if email:
            payload["email"] = email
        if user_id:
            payload["user_id"] = user_id
        return await self._request("POST", f"/teams/{team_id}/members/remove", json=payload)

    async def update_member_expiration(
        self,
        team_id: str | int,
        email: str,
        subscription_days: int | None = None,
        extend_days: int | None = None,
        expires_at: str | None = None,
        unlimited: bool = False,
        from_joined_at: bool = True,
    ) -> Any:
        payload: dict[str, Any] = {
            "email": email,
            "from_joined_at": from_joined_at,
        }
        if unlimited:
            payload["unlimited"] = True
        elif subscription_days is not None:
            payload["subscription_days"] = subscription_days
        elif extend_days is not None:
            payload["extend_days"] = extend_days
        elif expires_at is not None:
            payload["expires_at"] = expires_at

        return await self._request(
            "POST",
            f"/teams/{team_id}/members/expiration",
            json=payload,
        )

    async def get_expiring_members(
        self,
        within_days: int | None = None,
        expired_only: bool = False,
        team_id: str | int | None = None,
    ) -> Any:
        params: dict[str, Any] = {
            "expired_only": str(expired_only).lower(),
        }
        if within_days is not None:
            params["within_days"] = within_days
        if team_id is not None:
            params["team_id"] = team_id
        return await self._request("GET", "/members/expiring", params=params)

    async def trigger_expire_sweep(self) -> Any:
        return await self._request("POST", "/members/expire-sweep")

    # --- Invites (Đơn hàng) ---
    async def get_invites(
        self,
        status: str | None = None,
        pool: str | None = None,
        q: str | None = None,
        limit: int = 200,
        reveal: bool = True,
    ) -> Any:
        params: dict[str, Any] = {
            "limit": limit,
            "reveal": str(reveal).lower(),
        }
        if status:
            params["status"] = status
        if pool:
            params["pool"] = pool
        if q:
            params["q"] = q
        return await self._request("GET", "/invites", params=params)

    async def create_invite(
        self,
        order_code: str,
        email: str,
        attempt: int = 1,
        pool: str = "canva_default",
        user_ref: str | None = None,
        subscription_days: int | None = None,
        run_immediately: bool = False,
    ) -> Any:
        payload: dict[str, Any] = {
            "order_code": order_code,
            "email": email,
            "attempt": attempt,
            "pool": pool,
            "run_immediately": run_immediately,
        }
        if user_ref:
            payload["user_ref"] = user_ref
        if subscription_days is not None:
            payload["subscription_days"] = subscription_days
        return await self._request("POST", "/invites", json=payload)

    async def get_invite_detail(self, order_code: str) -> Any:
        return await self._request("GET", f"/invites/{order_code}")

    async def reinvite(
        self,
        order_code: str,
        email: str,
        attempt: int,
        subscription_days: int | None = None,
    ) -> Any:
        payload: dict[str, Any] = {
            "email": email,
            "attempt": attempt,
        }
        if subscription_days is not None:
            payload["subscription_days"] = subscription_days
        return await self._request("POST", f"/invites/{order_code}/reinvite", json=payload)

    async def extend_invite(
        self,
        order_code: str,
        extend_days: int | None = None,
        subscription_days: int | None = None,
        expires_at: str | None = None,
        unlimited: bool = False,
        from_joined_at: bool = True,
    ) -> Any:
        payload: dict[str, Any] = {
            "from_joined_at": from_joined_at,
        }
        if unlimited:
            payload["unlimited"] = True
        elif extend_days is not None:
            payload["extend_days"] = extend_days
        elif subscription_days is not None:
            payload["subscription_days"] = subscription_days
        elif expires_at is not None:
            payload["expires_at"] = expires_at

        return await self._request("POST", f"/invites/{order_code}/extend", json=payload)

    async def cancel_invite(self, order_code: str, pool: str = "canva_default") -> Any:
        return await self._request(
            "POST",
            f"/invites/{order_code}/cancel",
            json={"pool": pool},
        )

    async def resolve_invite(
        self,
        order_code: str,
        resolution: str,  # "joined" | "not_joined_expired"
        note: str | None = None,
    ) -> Any:
        payload = {"resolution": resolution, "note": note}
        return await self._request("POST", f"/invites/{order_code}/resolve", json=payload)

    # --- Events ---
    async def get_events(
        self,
        after: int = 0,
        limit: int = 100,
        ack_seq: int | None = None,
    ) -> Any:
        headers = {}
        if ack_seq is not None:
            headers["X-Canva-Ack-Seq"] = str(ack_seq)
        return await self._request(
            "GET",
            "/events",
            params={"after": after, "limit": limit},
            headers=headers,
        )


canva_client = CanvaClient()
