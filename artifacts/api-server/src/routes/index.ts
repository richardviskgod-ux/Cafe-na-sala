import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import portalRouter from "./portal";
import catalogRouter from "./catalog";
import productsRouter from "./products";
import clientsRouter from "./clients";
import salesRouter from "./sales";
import adminRouter from "./admin";
import ordersRouter from "./orders";
import cashflowRouter from "./cashflow";
import eventsRouter from "./events";
import sellersRouter from "./sellers";
import billsRouter from "./bills";
import quotesRouter from "./quotes";
import aiRouter from "./ai";
import profileRouter from "./profile";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(portalRouter);
router.use(catalogRouter);
router.use(productsRouter);
router.use(clientsRouter);
router.use(salesRouter);
router.use(adminRouter);
router.use(ordersRouter);
router.use(cashflowRouter);
router.use(eventsRouter);
router.use(sellersRouter);
router.use(billsRouter);
router.use(quotesRouter);
router.use(aiRouter);
router.use(profileRouter);

export default router;
