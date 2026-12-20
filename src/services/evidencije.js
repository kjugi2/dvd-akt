import { db } from "../lib/firebase";
import { createBookService } from "./evidencijeCore.js";

export const { saveControlEquipment, removeControlEquipment, saveControlEntry, removeControlEntry, saveManualStock, removeManualStock, saveLoans, returnLoan, removeLoan, saveOperationalFault, saveVehicleTrip, removeOperationalEvent } = createBookService(db);
