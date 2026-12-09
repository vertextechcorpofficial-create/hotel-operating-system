"use client";

import { useLayoutEffect } from "react";
import "./mobile-theme.css";

/**
 * Turns on the Manila Bayfront look while a /hos/<module>/mobile page is mounted.
 * It adds one class to <body> (so dialogs and sheets in portals are themed too)
 * and removes it again on unmount, so the desktop HOS is never affected.
 * Renders nothing.
 */
export function MobileTheme() {
    useLayoutEffect(() => {
        document.body.classList.add("hos-mobile");
        return () => document.body.classList.remove("hos-mobile");
    }, []);
    return null;
}
