export const protect = async (req, res, next) => {
    try {
        const auth = req.auth?.bind(req);
        const authData = auth ? await auth() : null;
        const userId = authData?.userId || req.clerkUser?.id;

        if (!userId) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        return next();
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: error.code || error.message });
    }
};